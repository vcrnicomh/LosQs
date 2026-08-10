import { Router } from "express";
import { eq, sql } from "drizzle-orm";
import { db, cajaSessionsTable, cajaMovementsTable, salesTable, usersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

function formatSession(s: typeof cajaSessionsTable.$inferSelect, userName?: string) {
  return {
    id: s.id, userId: s.userId, userName: userName ?? null,
    openedAt: s.openedAt, closedAt: s.closedAt ?? null,
    initialBalance: parseFloat(s.initialBalance),
    finalBalance: s.finalBalance != null ? parseFloat(s.finalBalance) : null,
    countedBalance: s.countedBalance != null ? parseFloat(s.countedBalance) : null,
    difference: s.difference != null ? parseFloat(s.difference) : null,
    cashSales: s.cashSales != null ? parseFloat(s.cashSales) : null,
    cardSales: s.cardSales != null ? parseFloat(s.cardSales) : null,
    transferSales: s.transferSales != null ? parseFloat(s.transferSales) : null,
    totalSales: s.totalSales != null ? parseFloat(s.totalSales) : null,
    status: s.status,
  };
}

router.get("/caja/current", requireAuth, async (_req, res): Promise<void> => {
  const [session] = await db
    .select({ s: cajaSessionsTable, userName: usersTable.name })
    .from(cajaSessionsTable)
    .leftJoin(usersTable, eq(cajaSessionsTable.userId, usersTable.id))
    .where(eq(cajaSessionsTable.status, "open"))
    .limit(1);

  if (!session) { res.status(404).json({ error: "No hay caja abierta" }); return; }
  res.json(formatSession(session.s, session.userName ?? undefined));
});

router.post("/caja/open", requireAuth, async (req, res): Promise<void> => {
  const [existing] = await db.select().from(cajaSessionsTable).where(eq(cajaSessionsTable.status, "open")).limit(1);
  if (existing) { res.status(400).json({ error: "Ya hay una caja abierta" }); return; }

  const { initialBalance } = req.body as { initialBalance?: number };
  if (initialBalance == null) { res.status(400).json({ error: "Saldo inicial requerido" }); return; }

  const [session] = await db.insert(cajaSessionsTable).values({
    userId: req.session.userId!,
    initialBalance: String(initialBalance),
  }).returning();

  res.status(201).json(formatSession(session, req.session.userName));
});

router.post("/caja/close", requireAuth, async (req, res): Promise<void> => {
  const [session] = await db.select().from(cajaSessionsTable).where(eq(cajaSessionsTable.status, "open")).limit(1);
  if (!session) { res.status(404).json({ error: "No hay caja abierta" }); return; }

  const { countedBalance } = req.body as { countedBalance?: number };
  if (countedBalance == null) { res.status(400).json({ error: "Saldo contado requerido" }); return; }

  // Calculate sales by payment method since session opened
  const [cashRow] = await db.select({ total: sql<string>`coalesce(sum(total::numeric),0)` }).from(salesTable)
    .where(sql`created_at >= ${session.openedAt} and payment_method = 'efectivo'`);
  const [cardRow] = await db.select({ total: sql<string>`coalesce(sum(total::numeric),0)` }).from(salesTable)
    .where(sql`created_at >= ${session.openedAt} and payment_method = 'tarjeta'`);
  const [transferRow] = await db.select({ total: sql<string>`coalesce(sum(total::numeric),0)` }).from(salesTable)
    .where(sql`created_at >= ${session.openedAt} and payment_method = 'transferencia'`);

  const cashSales = parseFloat(cashRow?.total ?? "0");
  const cardSales = parseFloat(cardRow?.total ?? "0");
  const transferSales = parseFloat(transferRow?.total ?? "0");
  const totalSales = cashSales + cardSales + transferSales;
  const finalBalance = parseFloat(session.initialBalance) + cashSales;
  const difference = countedBalance - finalBalance;

  const [updated] = await db.update(cajaSessionsTable).set({
    status: "closed",
    closedAt: new Date(),
    finalBalance: String(finalBalance.toFixed(2)),
    countedBalance: String(countedBalance),
    difference: String(difference.toFixed(2)),
    cashSales: String(cashSales.toFixed(2)),
    cardSales: String(cardSales.toFixed(2)),
    transferSales: String(transferSales.toFixed(2)),
    totalSales: String(totalSales.toFixed(2)),
  }).where(eq(cajaSessionsTable.id, session.id)).returning();

  res.json(formatSession(updated, req.session.userName));
});

router.get("/caja/movements", requireAuth, async (_req, res): Promise<void> => {
  const [session] = await db.select().from(cajaSessionsTable).where(eq(cajaSessionsTable.status, "open")).limit(1);
  if (!session) { res.json([]); return; }

  const rows = await db
    .select({
      id: cajaMovementsTable.id, sessionId: cajaMovementsTable.sessionId,
      userId: cajaMovementsTable.userId, userName: usersTable.name,
      type: cajaMovementsTable.type, amount: cajaMovementsTable.amount,
      balanceBefore: cajaMovementsTable.balanceBefore, balanceAfter: cajaMovementsTable.balanceAfter,
      concept: cajaMovementsTable.concept, createdAt: cajaMovementsTable.createdAt,
    })
    .from(cajaMovementsTable)
    .leftJoin(usersTable, eq(cajaMovementsTable.userId, usersTable.id))
    .where(eq(cajaMovementsTable.sessionId, session.id))
    .orderBy(cajaMovementsTable.createdAt);

  res.json(rows.map((r) => ({
    ...r, amount: parseFloat(r.amount),
    balanceBefore: parseFloat(r.balanceBefore), balanceAfter: parseFloat(r.balanceAfter),
  })));
});

router.post("/caja/movements", requireAuth, async (req, res): Promise<void> => {
  const [session] = await db.select().from(cajaSessionsTable).where(eq(cajaSessionsTable.status, "open")).limit(1);
  if (!session) { res.status(404).json({ error: "No hay caja abierta" }); return; }

  const { type, amount, concept } = req.body as { type?: string; amount?: number; concept?: string };
  if (!type || amount == null || !concept) {
    res.status(400).json({ error: "type, amount y concept requeridos" });
    return;
  }

  const lastMovements = await db.select().from(cajaMovementsTable).where(eq(cajaMovementsTable.sessionId, session.id)).orderBy(sql`created_at desc`).limit(1);
  const balanceBefore = lastMovements.length > 0 ? parseFloat(lastMovements[0].balanceAfter) : parseFloat(session.initialBalance);
  const balanceAfter = type === "ingreso" ? balanceBefore + amount : balanceBefore - amount;

  const [movement] = await db.insert(cajaMovementsTable).values({
    sessionId: session.id, userId: req.session.userId!,
    type: type as any, amount: String(amount),
    balanceBefore: String(balanceBefore.toFixed(2)),
    balanceAfter: String(balanceAfter.toFixed(2)),
    concept,
  }).returning();

  res.status(201).json({
    ...movement, amount: parseFloat(movement.amount),
    balanceBefore: parseFloat(movement.balanceBefore),
    balanceAfter: parseFloat(movement.balanceAfter),
    userName: req.session.userName ?? null,
  });
});

router.get("/caja/sessions", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select({ s: cajaSessionsTable, userName: usersTable.name })
    .from(cajaSessionsTable)
    .leftJoin(usersTable, eq(cajaSessionsTable.userId, usersTable.id))
    .orderBy(cajaSessionsTable.openedAt);

  res.json(rows.map((r) => formatSession(r.s, r.userName ?? undefined)));
});

export default router;
