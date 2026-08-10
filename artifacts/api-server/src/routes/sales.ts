import { Router } from "express";
import { eq, and, gte, lte } from "drizzle-orm";
import { db, salesTable, saleItemsTable, productsTable, customersTable, usersTable, inventoryMovementsTable, cajaSessionsTable, cajaMovementsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/sales", requireAuth, async (req, res): Promise<void> => {
  const { from, to, customerId } = req.query as Record<string, string>;
  const conditions = [];
  if (from) conditions.push(gte(salesTable.date, from));
  if (to) conditions.push(lte(salesTable.date, to));
  if (customerId) conditions.push(eq(salesTable.customerId, parseInt(customerId, 10)));

  const rows = await db
    .select({
      id: salesTable.id, customerId: salesTable.customerId,
      customerName: customersTable.name, userId: salesTable.userId,
      userName: usersTable.name, date: salesTable.date,
      subtotal: salesTable.subtotal, discount: salesTable.discount,
      tax: salesTable.tax, total: salesTable.total,
      paymentMethod: salesTable.paymentMethod, amountPaid: salesTable.amountPaid,
      change: salesTable.change, status: salesTable.status, notes: salesTable.notes,
      createdAt: salesTable.createdAt,
    })
    .from(salesTable)
    .leftJoin(customersTable, eq(salesTable.customerId, customersTable.id))
    .leftJoin(usersTable, eq(salesTable.userId, usersTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(salesTable.createdAt);

  res.json(rows.map(formatSaleRow));
});

router.post("/sales", requireAuth, async (req, res): Promise<void> => {
  const body = req.body as any;
  if (!body.customerId || !body.paymentMethod || !body.items?.length) {
    res.status(400).json({ error: "customerId, paymentMethod y items requeridos" });
    return;
  }

  const userId = req.session.userId!;
  const today = new Date().toISOString().slice(0, 10);
  let subtotal = 0;
  const itemDetails: any[] = [];

  for (const item of body.items) {
    const [product] = await db.select().from(productsTable).where(eq(productsTable.id, item.productId));
    if (!product) { res.status(404).json({ error: `Producto ${item.productId} no encontrado` }); return; }

    const qty = parseFloat(String(item.quantity));
    const price = parseFloat(String(item.unitPrice));
    const disc = parseFloat(String(item.discount ?? 0));
    const taxPct = parseFloat(product.taxPct);
    const lineBase = qty * price * (1 - disc / 100);
    const lineTax = lineBase * (taxPct / 100);
    const lineSubtotal = lineBase + lineTax;

    if (parseFloat(product.stock) < qty) {
      res.status(400).json({ error: `Stock insuficiente para ${product.name}` });
      return;
    }

    subtotal += lineSubtotal;
    itemDetails.push({ product, qty, price, disc, lineBase, lineTax, lineSubtotal });
  }

  const globalDisc = parseFloat(String(body.discount ?? 0));
  const finalTotal = subtotal * (1 - globalDisc / 100);
  const discAmount = subtotal - finalTotal;
  const taxAmount = itemDetails.reduce((s, i) => s + i.lineTax, 0);
  const amountPaid = parseFloat(String(body.amountPaid));
  const change = Math.max(0, amountPaid - finalTotal);

  const [sale] = await db.insert(salesTable).values({
    customerId: parseInt(String(body.customerId), 10),
    userId,
    date: today,
    subtotal: String(subtotal.toFixed(2)),
    discount: String(discAmount.toFixed(2)),
    tax: String(taxAmount.toFixed(2)),
    total: String(finalTotal.toFixed(2)),
    paymentMethod: body.paymentMethod,
    amountPaid: String(amountPaid.toFixed(2)),
    change: String(change.toFixed(2)),
    notes: body.notes ?? null,
  }).returning();

  const insertedItems = [];
  for (let i = 0; i < body.items.length; i++) {
    const { product, qty, price, disc, lineTax, lineSubtotal } = itemDetails[i];
    const stockBefore = parseFloat(product.stock);
    const stockAfter = stockBefore - qty;

    await db.update(productsTable).set({ stock: String(stockAfter) }).where(eq(productsTable.id, product.id));
    await db.insert(inventoryMovementsTable).values({
      productId: product.id, userId,
      type: "venta", quantity: String(qty),
      stockBefore: String(stockBefore), stockAfter: String(stockAfter),
      reference: `venta-${sale.id}`,
    });

    const [si] = await db.insert(saleItemsTable).values({
      saleId: sale.id, productId: product.id,
      quantity: String(qty), unitPrice: String(price),
      discount: String(disc), tax: String(lineTax.toFixed(2)),
      subtotal: String(lineSubtotal.toFixed(2)),
    }).returning();

    insertedItems.push({
      ...si, productName: product.name, unit: product.unit,
      quantity: parseFloat(si.quantity), unitPrice: parseFloat(si.unitPrice),
      discount: parseFloat(si.discount), tax: parseFloat(si.tax), subtotal: parseFloat(si.subtotal),
    });
  }

  // Update caja if an open session exists
  const [openSession] = await db.select().from(cajaSessionsTable).where(eq(cajaSessionsTable.status, "open")).limit(1);
  if (openSession) {
    const currentBalance = parseFloat(openSession.initialBalance);
    await db.insert(cajaMovementsTable).values({
      sessionId: openSession.id, userId,
      type: "venta", amount: String(finalTotal.toFixed(2)),
      balanceBefore: String(currentBalance.toFixed(2)),
      balanceAfter: String((currentBalance + finalTotal).toFixed(2)),
      concept: `Venta #${sale.id}`,
    });
  }

  const [customer] = await db.select().from(customersTable).where(eq(customersTable.id, sale.customerId));
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, sale.userId));

  res.status(201).json({
    ...sale, customerName: customer?.name ?? null, userName: user?.name ?? null,
    subtotal: parseFloat(sale.subtotal), discount: parseFloat(sale.discount),
    tax: parseFloat(sale.tax), total: parseFloat(sale.total),
    amountPaid: parseFloat(sale.amountPaid), change: parseFloat(sale.change),
    items: insertedItems,
  });
});

router.get("/sales/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [sale] = await db
    .select({
      id: salesTable.id, customerId: salesTable.customerId,
      customerName: customersTable.name, userId: salesTable.userId,
      userName: usersTable.name, date: salesTable.date,
      subtotal: salesTable.subtotal, discount: salesTable.discount,
      tax: salesTable.tax, total: salesTable.total,
      paymentMethod: salesTable.paymentMethod, amountPaid: salesTable.amountPaid,
      change: salesTable.change, status: salesTable.status, notes: salesTable.notes,
      createdAt: salesTable.createdAt,
    })
    .from(salesTable)
    .leftJoin(customersTable, eq(salesTable.customerId, customersTable.id))
    .leftJoin(usersTable, eq(salesTable.userId, usersTable.id))
    .where(eq(salesTable.id, id));

  if (!sale) { res.status(404).json({ error: "No encontrado" }); return; }

  const items = await db
    .select({
      productId: saleItemsTable.productId, productName: productsTable.name,
      unit: productsTable.unit, quantity: saleItemsTable.quantity,
      unitPrice: saleItemsTable.unitPrice, discount: saleItemsTable.discount,
      tax: saleItemsTable.tax, subtotal: saleItemsTable.subtotal,
    })
    .from(saleItemsTable)
    .leftJoin(productsTable, eq(saleItemsTable.productId, productsTable.id))
    .where(eq(saleItemsTable.saleId, id));

  res.json({
    ...formatSaleRow(sale),
    items: items.map((i) => ({
      ...i, quantity: parseFloat(i.quantity), unitPrice: parseFloat(i.unitPrice),
      discount: parseFloat(i.discount), tax: parseFloat(i.tax), subtotal: parseFloat(i.subtotal),
    })),
  });
});

function formatSaleRow(r: any) {
  return {
    ...r, subtotal: parseFloat(r.subtotal), discount: parseFloat(r.discount),
    tax: parseFloat(r.tax), total: parseFloat(r.total),
    amountPaid: parseFloat(r.amountPaid), change: parseFloat(r.change), items: [],
  };
}

export default router;
