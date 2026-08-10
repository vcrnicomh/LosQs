import { Router } from "express";
import { eq, sql } from "drizzle-orm";
import { db, customersTable, salesTable, usersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/customers", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: customersTable.id, name: customersTable.name,
      phone: customersTable.phone, email: customersTable.email,
      address: customersTable.address, rfc: customersTable.rfc,
      notes: customersTable.notes, active: customersTable.active,
      createdAt: customersTable.createdAt,
      totalSpent: sql<string>`coalesce(sum(${salesTable.total}::numeric), 0)`,
      lastPurchaseAt: sql<string>`max(${salesTable.createdAt})`,
    })
    .from(customersTable)
    .leftJoin(salesTable, eq(customersTable.id, salesTable.customerId))
    .groupBy(customersTable.id)
    .orderBy(customersTable.name);

  res.json(rows.map((r) => ({
    ...r,
    totalSpent: parseFloat(r.totalSpent ?? "0"),
    lastPurchaseAt: r.lastPurchaseAt ?? null,
  })));
});

router.post("/customers", requireAuth, async (req, res): Promise<void> => {
  const body = req.body as any;
  if (!body.name) { res.status(400).json({ error: "Nombre requerido" }); return; }
  const [row] = await db.insert(customersTable).values({
    name: body.name, phone: body.phone ?? null, email: body.email ?? null,
    address: body.address ?? null, rfc: body.rfc ?? null, notes: body.notes ?? null,
    active: body.active ?? true,
  }).returning();
  res.status(201).json({ ...row, totalSpent: 0, lastPurchaseAt: null });
});

router.get("/customers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [row] = await db.select().from(customersTable).where(eq(customersTable.id, id));
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json({ ...row, totalSpent: null, lastPurchaseAt: null });
});

router.put("/customers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const body = req.body as any;
  const [row] = await db.update(customersTable).set({
    name: body.name, phone: body.phone ?? null, email: body.email ?? null,
    address: body.address ?? null, rfc: body.rfc ?? null, notes: body.notes ?? null,
    active: body.active ?? true,
  }).where(eq(customersTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json({ ...row, totalSpent: null, lastPurchaseAt: null });
});

router.delete("/customers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [row] = await db.update(customersTable).set({ active: false }).where(eq(customersTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json({ ...row, totalSpent: null, lastPurchaseAt: null });
});

router.get("/customers/:id/sales", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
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
    .where(eq(salesTable.customerId, id))
    .orderBy(salesTable.date);

  res.json(rows.map((r) => ({
    ...r, subtotal: parseFloat(r.subtotal), discount: parseFloat(r.discount),
    tax: parseFloat(r.tax), total: parseFloat(r.total),
    amountPaid: parseFloat(r.amountPaid), change: parseFloat(r.change), items: [],
  })));
});

export default router;
