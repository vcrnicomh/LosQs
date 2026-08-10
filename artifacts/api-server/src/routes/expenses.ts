import { Router } from "express";
import { eq, and, gte, lte } from "drizzle-orm";
import { db, expensesTable, expenseCategoriesTable, usersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/expenses", requireAuth, async (req, res): Promise<void> => {
  const { from, to, categoryId } = req.query as Record<string, string>;
  const conditions = [];
  if (from) conditions.push(gte(expensesTable.date, from));
  if (to) conditions.push(lte(expensesTable.date, to));
  if (categoryId) conditions.push(eq(expensesTable.categoryId, parseInt(categoryId, 10)));

  const rows = await db
    .select({
      id: expensesTable.id, date: expensesTable.date,
      categoryId: expensesTable.categoryId, categoryName: expenseCategoriesTable.name,
      description: expensesTable.description, amount: expensesTable.amount,
      paymentMethod: expensesTable.paymentMethod, userId: expensesTable.userId,
      userName: usersTable.name, createdAt: expensesTable.createdAt,
    })
    .from(expensesTable)
    .leftJoin(expenseCategoriesTable, eq(expensesTable.categoryId, expenseCategoriesTable.id))
    .leftJoin(usersTable, eq(expensesTable.userId, usersTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(expensesTable.date);

  res.json(rows.map((r) => ({ ...r, amount: parseFloat(r.amount) })));
});

router.post("/expenses", requireAuth, async (req, res): Promise<void> => {
  const body = req.body as any;
  if (!body.categoryId || !body.description || body.amount == null || !body.date) {
    res.status(400).json({ error: "categoryId, description, amount y date requeridos" });
    return;
  }
  const [row] = await db.insert(expensesTable).values({
    date: body.date, categoryId: parseInt(String(body.categoryId), 10),
    description: body.description, amount: String(body.amount),
    paymentMethod: body.paymentMethod ?? "efectivo", userId: req.session.userId!,
  }).returning();
  const [cat] = await db.select().from(expenseCategoriesTable).where(eq(expenseCategoriesTable.id, row.categoryId));
  res.status(201).json({ ...row, amount: parseFloat(row.amount), categoryName: cat?.name ?? null, userName: req.session.userName ?? null });
});

router.put("/expenses/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const body = req.body as any;
  const [row] = await db.update(expensesTable).set({
    date: body.date, categoryId: parseInt(String(body.categoryId), 10),
    description: body.description, amount: String(body.amount),
    paymentMethod: body.paymentMethod ?? "efectivo",
  }).where(eq(expensesTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  const [cat] = await db.select().from(expenseCategoriesTable).where(eq(expenseCategoriesTable.id, row.categoryId));
  res.json({ ...row, amount: parseFloat(row.amount), categoryName: cat?.name ?? null, userName: req.session.userName ?? null });
});

router.delete("/expenses/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  await db.delete(expensesTable).where(eq(expensesTable.id, id));
  res.sendStatus(204);
});

router.get("/expense-categories", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db.select().from(expenseCategoriesTable).orderBy(expenseCategoriesTable.name);
  res.json(rows);
});

export default router;
