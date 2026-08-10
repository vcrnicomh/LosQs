import { Router } from "express";
import { eq, and, gte, lte } from "drizzle-orm";
import { db, inventoryMovementsTable, productsTable, usersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/inventory/movements", requireAuth, async (req, res): Promise<void> => {
  const { productId, type, from, to } = req.query as Record<string, string>;

  const conditions = [];
  if (productId) conditions.push(eq(inventoryMovementsTable.productId, parseInt(productId, 10)));
  if (type) conditions.push(eq(inventoryMovementsTable.type, type as any));
  if (from) conditions.push(gte(inventoryMovementsTable.createdAt, new Date(from)));
  if (to) conditions.push(lte(inventoryMovementsTable.createdAt, new Date(to)));

  const rows = await db
    .select({
      id: inventoryMovementsTable.id,
      productId: inventoryMovementsTable.productId,
      productName: productsTable.name,
      type: inventoryMovementsTable.type,
      quantity: inventoryMovementsTable.quantity,
      stockBefore: inventoryMovementsTable.stockBefore,
      stockAfter: inventoryMovementsTable.stockAfter,
      userId: inventoryMovementsTable.userId,
      userName: usersTable.name,
      reason: inventoryMovementsTable.reason,
      reference: inventoryMovementsTable.reference,
      createdAt: inventoryMovementsTable.createdAt,
    })
    .from(inventoryMovementsTable)
    .leftJoin(productsTable, eq(inventoryMovementsTable.productId, productsTable.id))
    .leftJoin(usersTable, eq(inventoryMovementsTable.userId, usersTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(inventoryMovementsTable.createdAt);

  res.json(rows.map((r) => ({
    ...r,
    quantity: parseFloat(r.quantity),
    stockBefore: parseFloat(r.stockBefore),
    stockAfter: parseFloat(r.stockAfter),
  })));
});

router.post("/inventory/movements", requireAuth, async (req, res): Promise<void> => {
  const { productId, type, quantity, reason } = req.body as {
    productId?: number; type?: string; quantity?: number; reason?: string;
  };

  if (!productId || !type || quantity == null) {
    res.status(400).json({ error: "productId, type y quantity requeridos" });
    return;
  }

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, productId));
  if (!product) { res.status(404).json({ error: "Producto no encontrado" }); return; }

  const stockBefore = parseFloat(product.stock);
  let stockAfter = stockBefore;

  if (type === "ajuste_positivo") stockAfter = stockBefore + quantity;
  else if (type === "ajuste_negativo" || type === "merma") stockAfter = Math.max(0, stockBefore - quantity);
  else { res.status(400).json({ error: "Tipo de movimiento inválido para ajuste manual" }); return; }

  await db.update(productsTable).set({ stock: String(stockAfter) }).where(eq(productsTable.id, productId));

  const [movement] = await db.insert(inventoryMovementsTable).values({
    productId,
    userId: req.session.userId!,
    type: type as any,
    quantity: String(quantity),
    stockBefore: String(stockBefore),
    stockAfter: String(stockAfter),
    reason: reason ?? null,
    reference: null,
  }).returning();

  res.status(201).json({
    ...movement,
    quantity: parseFloat(movement.quantity),
    stockBefore: parseFloat(movement.stockBefore),
    stockAfter: parseFloat(movement.stockAfter),
    productName: product.name,
    userName: req.session.userName ?? null,
  });
});

export default router;
