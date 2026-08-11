/**
 * Shift stats — data scoped to the active caja session.
 * Used by the mobile Resumen tab so cashiers see their current shift totals,
 * not a calendar-day view that would be wrong for overnight or multi-cashier shifts.
 */
import { Router } from "express";
import { sql, eq, gte } from "drizzle-orm";
import {
  db,
  cajaSessionsTable,
  salesTable,
  customersTable,
  usersTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/shift/stats", requireAuth, async (_req, res): Promise<void> => {
  // Get the currently open caja session
  const [session] = await db
    .select({ s: cajaSessionsTable, userName: usersTable.name })
    .from(cajaSessionsTable)
    .leftJoin(usersTable, eq(cajaSessionsTable.userId, usersTable.id))
    .where(eq(cajaSessionsTable.status, "open"))
    .limit(1);

  if (!session) {
    res.status(404).json({ error: "No hay caja abierta" });
    return;
  }

  const { s: openSession } = session;
  const openedAt = openSession.openedAt; // timestamp — shift start

  // Aggregate totals by payment method since the session opened
  const [efectivoRow] = await db
    .select({ total: sql<string>`coalesce(sum(total::numeric), 0)`, count: sql<string>`count(*)` })
    .from(salesTable)
    .where(sql`created_at >= ${openedAt} and payment_method = 'efectivo'`);

  const [tarjetaRow] = await db
    .select({ total: sql<string>`coalesce(sum(total::numeric), 0)`, count: sql<string>`count(*)` })
    .from(salesTable)
    .where(sql`created_at >= ${openedAt} and payment_method = 'tarjeta'`);

  const [transferenciaRow] = await db
    .select({ total: sql<string>`coalesce(sum(total::numeric), 0)`, count: sql<string>`count(*)` })
    .from(salesTable)
    .where(sql`created_at >= ${openedAt} and payment_method = 'transferencia'`);

  const efectivoTotal = parseFloat(efectivoRow?.total ?? "0");
  const efectivoCount = parseInt(efectivoRow?.count ?? "0");
  const tarjetaTotal = parseFloat(tarjetaRow?.total ?? "0");
  const tarjetaCount = parseInt(tarjetaRow?.count ?? "0");
  const transferenciaTotal = parseFloat(transferenciaRow?.total ?? "0");
  const transferenciaCount = parseInt(transferenciaRow?.count ?? "0");

  const totalRevenue = efectivoTotal + tarjetaTotal + transferenciaTotal;
  const salesCount = efectivoCount + tarjetaCount + transferenciaCount;

  // Recent 5 sales since session opened
  const recentSales = await db
    .select({
      id: salesTable.id,
      customerName: customersTable.name,
      userName: usersTable.name,
      total: salesTable.total,
      paymentMethod: salesTable.paymentMethod,
      createdAt: salesTable.createdAt,
    })
    .from(salesTable)
    .leftJoin(customersTable, eq(salesTable.customerId, customersTable.id))
    .leftJoin(usersTable, eq(salesTable.userId, usersTable.id))
    .where(gte(salesTable.createdAt, openedAt))
    .orderBy(sql`created_at desc`)
    .limit(5);

  res.json({
    sessionId: openSession.id,
    openedAt: openSession.openedAt,
    initialBalance: parseFloat(openSession.initialBalance),
    salesCount,
    totalRevenue,
    paymentBreakdown: {
      efectivo: { total: efectivoTotal, count: efectivoCount },
      tarjeta: { total: tarjetaTotal, count: tarjetaCount },
      transferencia: { total: transferenciaTotal, count: transferenciaCount },
    },
    recentSales: recentSales.map((s) => ({
      id: s.id,
      customerName: s.customerName ?? null,
      userName: s.userName ?? null,
      total: parseFloat(s.total),
      paymentMethod: s.paymentMethod,
      createdAt: s.createdAt,
    })),
  });
});

export default router;
