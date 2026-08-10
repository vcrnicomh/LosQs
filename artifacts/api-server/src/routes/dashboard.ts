import { Router } from "express";
import { sql, gte, lte, and, eq, lt } from "drizzle-orm";
import { db, salesTable, purchasesTable, productsTable, customersTable, suppliersTable, cajaSessionsTable, saleItemsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/dashboard/stats", requireAuth, async (req, res): Promise<void> => {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);

  const [salesToday] = await db
    .select({ total: sql<string>`coalesce(sum(total::numeric), 0)` })
    .from(salesTable)
    .where(eq(salesTable.date, todayStr));

  const [salesMonth] = await db
    .select({ total: sql<string>`coalesce(sum(total::numeric), 0)` })
    .from(salesTable)
    .where(and(gte(salesTable.date, firstOfMonth), lte(salesTable.date, todayStr)));

  const [purchasesMonth] = await db
    .select({ total: sql<string>`coalesce(sum(total::numeric), 0)` })
    .from(purchasesTable)
    .where(and(gte(purchasesTable.date, firstOfMonth), lte(purchasesTable.date, todayStr)));

  const [lowStockRow] = await db
    .select({ count: sql<string>`count(*)` })
    .from(productsTable)
    .where(and(eq(productsTable.active, true), sql`stock::numeric <= min_stock::numeric`, sql`stock::numeric > 0`));

  const [outOfStockRow] = await db
    .select({ count: sql<string>`count(*)` })
    .from(productsTable)
    .where(and(eq(productsTable.active, true), sql`stock::numeric <= 0`));

  const [totalCustomersRow] = await db
    .select({ count: sql<string>`count(*)` })
    .from(customersTable)
    .where(eq(customersTable.active, true));

  const [totalSuppliersRow] = await db
    .select({ count: sql<string>`count(*)` })
    .from(suppliersTable)
    .where(eq(suppliersTable.active, true));

  // Calculate estimated profit (sales - purchases for this month)
  const profit = parseFloat(salesMonth?.total ?? "0") - parseFloat(purchasesMonth?.total ?? "0");

  // Get current caja balance
  const [openSession] = await db
    .select()
    .from(cajaSessionsTable)
    .where(eq(cajaSessionsTable.status, "open"))
    .limit(1);

  const cajaSaldo = openSession ? parseFloat(openSession.initialBalance) : 0;

  res.json({
    salesToday: parseFloat(salesToday?.total ?? "0"),
    salesMonth: parseFloat(salesMonth?.total ?? "0"),
    purchasesMonth: parseFloat(purchasesMonth?.total ?? "0"),
    estimatedProfit: profit,
    lowStockCount: parseInt(lowStockRow?.count ?? "0"),
    outOfStockCount: parseInt(outOfStockRow?.count ?? "0"),
    totalCustomers: parseInt(totalCustomersRow?.count ?? "0"),
    totalSuppliers: parseInt(totalSuppliersRow?.count ?? "0"),
    cajaSaldo,
  });
});

router.get("/dashboard/sales-chart", requireAuth, async (req, res): Promise<void> => {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }

  const rows = await db
    .select({
      date: salesTable.date,
      total: sql<string>`coalesce(sum(total::numeric), 0)`,
    })
    .from(salesTable)
    .where(and(gte(salesTable.date, days[0]), lte(salesTable.date, days[6])))
    .groupBy(salesTable.date);

  const map = new Map(rows.map((r) => [r.date, parseFloat(r.total)]));

  const result = days.map((d) => ({ date: d, total: map.get(d) ?? 0 }));
  res.json(result);
});

router.get("/dashboard/top-products", requireAuth, async (req, res): Promise<void> => {
  const rows = await db
    .select({
      productId: saleItemsTable.productId,
      name: productsTable.name,
      totalSold: sql<string>`sum(quantity::numeric)`,
      totalRevenue: sql<string>`sum(subtotal::numeric)`,
    })
    .from(saleItemsTable)
    .innerJoin(productsTable, eq(saleItemsTable.productId, productsTable.id))
    .groupBy(saleItemsTable.productId, productsTable.name)
    .orderBy(sql`sum(quantity::numeric) desc`)
    .limit(5);

  res.json(
    rows.map((r) => ({
      productId: r.productId,
      name: r.name,
      totalSold: parseFloat(r.totalSold ?? "0"),
      totalRevenue: parseFloat(r.totalRevenue ?? "0"),
    }))
  );
});

router.get("/dashboard/low-stock", requireAuth, async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(productsTable)
    .where(and(eq(productsTable.active, true), sql`stock::numeric <= min_stock::numeric`))
    .orderBy(sql`stock::numeric asc`)
    .limit(20);

  res.json(rows.map(formatProduct));
});

function formatProduct(p: typeof productsTable.$inferSelect) {
  return {
    id: p.id,
    sku: p.sku,
    barcode: p.barcode ?? null,
    name: p.name,
    description: p.description ?? null,
    categoryId: p.categoryId,
    categoryName: null,
    brand: p.brand ?? null,
    unit: p.unit,
    purchasePrice: parseFloat(p.purchasePrice),
    salePrice: parseFloat(p.salePrice),
    stock: parseFloat(p.stock),
    minStock: parseFloat(p.minStock),
    maxStock: parseFloat(p.maxStock),
    taxPct: parseFloat(p.taxPct),
    imageUrl: p.imageUrl ?? null,
    active: p.active,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export default router;
