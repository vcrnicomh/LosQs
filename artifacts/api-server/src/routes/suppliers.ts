import { Router } from "express";
import { eq, and, gte, lte } from "drizzle-orm";
import { db, suppliersTable, purchasesTable, usersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/suppliers", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db.select().from(suppliersTable).orderBy(suppliersTable.company);
  res.json(rows);
});

router.post("/suppliers", requireAuth, async (req, res): Promise<void> => {
  const body = req.body as any;
  if (!body.company) { res.status(400).json({ error: "Empresa requerida" }); return; }
  const [row] = await db.insert(suppliersTable).values({
    company: body.company, contactName: body.contactName ?? null,
    phone: body.phone ?? null, email: body.email ?? null,
    address: body.address ?? null, rfc: body.rfc ?? null,
    notes: body.notes ?? null, active: body.active ?? true,
  }).returning();
  res.status(201).json(row);
});

router.get("/suppliers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [row] = await db.select().from(suppliersTable).where(eq(suppliersTable.id, id));
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json(row);
});

router.put("/suppliers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const body = req.body as any;
  const [row] = await db.update(suppliersTable).set({
    company: body.company, contactName: body.contactName ?? null,
    phone: body.phone ?? null, email: body.email ?? null,
    address: body.address ?? null, rfc: body.rfc ?? null,
    notes: body.notes ?? null, active: body.active ?? true,
  }).where(eq(suppliersTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json(row);
});

router.delete("/suppliers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [row] = await db.update(suppliersTable).set({ active: false }).where(eq(suppliersTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json(row);
});

router.get("/suppliers/:id/purchases", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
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
    .where(eq(purchasesTable.supplierId, id))
    .orderBy(purchasesTable.date);

  res.json(rows.map((r) => ({
    ...r,
    subtotal: parseFloat(r.subtotal), discount: parseFloat(r.discount),
    tax: parseFloat(r.tax), total: parseFloat(r.total), items: [],
  })));
});

export default router;
