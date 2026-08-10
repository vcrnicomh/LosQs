import { Router } from "express";
import { eq, and, gte, lte } from "drizzle-orm";
import { db, purchasesTable, purchaseItemsTable, productsTable, suppliersTable, inventoryMovementsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/purchases", requireAuth, async (req, res): Promise<void> => {
  const { from, to, supplierId } = req.query as Record<string, string>;
  const conditions = [];
  if (from) conditions.push(gte(purchasesTable.date, from));
  if (to) conditions.push(lte(purchasesTable.date, to));
  if (supplierId) conditions.push(eq(purchasesTable.supplierId, parseInt(supplierId, 10)));

  const rows = await db
    .select({
      id: purchasesTable.id, supplierId: purchasesTable.supplierId,
      supplierName: suppliersTable.company, invoiceNumber: purchasesTable.invoiceNumber,
      date: purchasesTable.date, subtotal: purchasesTable.subtotal,
      discount: purchasesTable.discount, tax: purchasesTable.tax,
      total: purchasesTable.total, status: purchasesTable.status,
      notes: purchasesTable.notes, createdAt: purchasesTable.createdAt,
    })
    .from(purchasesTable)
    .leftJoin(suppliersTable, eq(purchasesTable.supplierId, suppliersTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(purchasesTable.date);

  res.json(rows.map((r) => ({
    ...r, subtotal: parseFloat(r.subtotal), discount: parseFloat(r.discount),
    tax: parseFloat(r.tax), total: parseFloat(r.total), items: [],
  })));
});

router.post("/purchases", requireAuth, async (req, res): Promise<void> => {
  const body = req.body as any;
  if (!body.supplierId || !body.date || !body.items?.length) {
    res.status(400).json({ error: "supplierId, date y items requeridos" });
    return;
  }

  const userId = req.session.userId!;
  let subtotal = 0;
  const itemDetails: any[] = [];

  for (const item of body.items) {
    const [product] = await db.select().from(productsTable).where(eq(productsTable.id, item.productId));
    if (!product) { res.status(404).json({ error: `Producto ${item.productId} no encontrado` }); return; }

    const qty = parseFloat(String(item.quantity));
    const cost = parseFloat(String(item.unitCost));
    const disc = parseFloat(String(item.discount ?? 0));
    const taxPct = parseFloat(product.taxPct);
    const lineSubtotal = qty * cost * (1 - disc / 100);
    const lineTax = lineSubtotal * (taxPct / 100);

    subtotal += lineSubtotal + lineTax;
    itemDetails.push({ product, qty, cost, disc, lineSubtotal, lineTax });
  }

  const globalDisc = parseFloat(String(body.discount ?? 0));
  const finalTotal = subtotal * (1 - globalDisc / 100);
  const discAmount = subtotal - finalTotal;
  const taxAmount = itemDetails.reduce((s, i) => s + i.lineTax, 0);

  const [purchase] = await db.insert(purchasesTable).values({
    supplierId: parseInt(String(body.supplierId), 10),
    userId,
    invoiceNumber: body.invoiceNumber ?? null,
    date: body.date,
    subtotal: String(subtotal.toFixed(2)),
    discount: String(discAmount.toFixed(2)),
    tax: String(taxAmount.toFixed(2)),
    total: String(finalTotal.toFixed(2)),
    notes: body.notes ?? null,
  }).returning();

  const insertedItems = [];
  for (let i = 0; i < body.items.length; i++) {
    const { product, qty, cost, disc, lineSubtotal, lineTax } = itemDetails[i];
    const stockBefore = parseFloat(product.stock);
    const stockAfter = stockBefore + qty;

    await db.update(productsTable).set({
      stock: String(stockAfter),
      purchasePrice: String(cost),
    }).where(eq(productsTable.id, product.id));

    await db.insert(inventoryMovementsTable).values({
      productId: product.id, userId,
      type: "compra", quantity: String(qty),
      stockBefore: String(stockBefore), stockAfter: String(stockAfter),
      reference: `compra-${purchase.id}`,
    });

    const [pi] = await db.insert(purchaseItemsTable).values({
      purchaseId: purchase.id, productId: product.id,
      quantity: String(qty), unitCost: String(cost),
      discount: String(disc), tax: String(lineTax.toFixed(2)),
      subtotal: String((lineSubtotal + lineTax).toFixed(2)),
    }).returning();

    insertedItems.push({
      ...pi, productName: product.name,
      quantity: parseFloat(pi.quantity), unitCost: parseFloat(pi.unitCost),
      discount: parseFloat(pi.discount), tax: parseFloat(pi.tax), subtotal: parseFloat(pi.subtotal),
    });
  }

  const [supplier] = await db.select().from(suppliersTable).where(eq(suppliersTable.id, purchase.supplierId));

  res.status(201).json({
    ...purchase, supplierName: supplier?.company ?? null,
    subtotal: parseFloat(purchase.subtotal), discount: parseFloat(purchase.discount),
    tax: parseFloat(purchase.tax), total: parseFloat(purchase.total), items: insertedItems,
  });
});

router.get("/purchases/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [purchase] = await db
    .select({
      id: purchasesTable.id, supplierId: purchasesTable.supplierId,
      supplierName: suppliersTable.company, invoiceNumber: purchasesTable.invoiceNumber,
      date: purchasesTable.date, subtotal: purchasesTable.subtotal,
      discount: purchasesTable.discount, tax: purchasesTable.tax,
      total: purchasesTable.total, status: purchasesTable.status,
      notes: purchasesTable.notes, createdAt: purchasesTable.createdAt,
    })
    .from(purchasesTable)
    .leftJoin(suppliersTable, eq(purchasesTable.supplierId, suppliersTable.id))
    .where(eq(purchasesTable.id, id));

  if (!purchase) { res.status(404).json({ error: "No encontrado" }); return; }

  const items = await db
    .select({
      productId: purchaseItemsTable.productId, productName: productsTable.name,
      quantity: purchaseItemsTable.quantity, unitCost: purchaseItemsTable.unitCost,
      discount: purchaseItemsTable.discount, tax: purchaseItemsTable.tax,
      subtotal: purchaseItemsTable.subtotal,
    })
    .from(purchaseItemsTable)
    .leftJoin(productsTable, eq(purchaseItemsTable.productId, productsTable.id))
    .where(eq(purchaseItemsTable.purchaseId, id));

  res.json({
    ...purchase, subtotal: parseFloat(purchase.subtotal), discount: parseFloat(purchase.discount),
    tax: parseFloat(purchase.tax), total: parseFloat(purchase.total),
    items: items.map((i) => ({
      ...i, quantity: parseFloat(i.quantity), unitCost: parseFloat(i.unitCost),
      discount: parseFloat(i.discount), tax: parseFloat(i.tax), subtotal: parseFloat(i.subtotal),
    })),
  });
});

export default router;
