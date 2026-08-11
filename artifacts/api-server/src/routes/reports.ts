import { Router } from "express";
import { sql, and, gte, lte, eq } from "drizzle-orm";
import { db, salesTable, purchasesTable, productsTable, expensesTable, saleItemsTable, customersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router = Router();

router.get("/reports/sales", requireAuth, async (req, res): Promise<void> => {
  const { from, to, groupBy = "day" } = req.query as Record<string, string>;
  if (!from || !to) { res.status(400).json({ error: "from y to requeridos" }); return; }

  const conditions = [gte(salesTable.date, from), lte(salesTable.date, to)];

  const [totals] = await db.select({
    totalSales: sql<string>`count(*)`,
    totalRevenue: sql<string>`coalesce(sum(total::numeric), 0)`,
    totalTax: sql<string>`coalesce(sum(tax::numeric), 0)`,
    totalDiscount: sql<string>`coalesce(sum(discount::numeric), 0)`,
  }).from(salesTable).where(and(...conditions));

  let groupedData: any[] = [];
  if (groupBy === "day") {
    const rows = await db.select({
      label: salesTable.date,
      count: sql<string>`count(*)`,
      total: sql<string>`coalesce(sum(total::numeric), 0)`,
    }).from(salesTable).where(and(...conditions)).groupBy(salesTable.date).orderBy(salesTable.date);
    groupedData = rows.map((r) => ({ label: r.label, count: parseInt(r.count), total: parseFloat(r.total) }));
  } else if (groupBy === "paymentMethod") {
    const rows = await db.select({
      label: salesTable.paymentMethod,
      count: sql<string>`count(*)`,
      total: sql<string>`coalesce(sum(total::numeric), 0)`,
    }).from(salesTable).where(and(...conditions)).groupBy(salesTable.paymentMethod);
    groupedData = rows.map((r) => ({ label: r.label, count: parseInt(r.count), total: parseFloat(r.total) }));
  }

  res.json({
    totalSales: parseInt(totals?.totalSales ?? "0"),
    totalRevenue: parseFloat(totals?.totalRevenue ?? "0"),
    totalTax: parseFloat(totals?.totalTax ?? "0"),
    totalDiscount: parseFloat(totals?.totalDiscount ?? "0"),
    groupedData,
  });
});

router.get("/reports/sales/detail", requireAuth, requireRole("admin", "encargado"), async (req, res): Promise<void> => {
  const { from, to } = req.query as Record<string, string>;
  if (!from || !to) { res.status(400).json({ error: "from y to requeridos" }); return; }

  const conditions = [gte(salesTable.date, from), lte(salesTable.date, to)];

  const rows = await db
    .select({
      saleId: salesTable.id,
      date: salesTable.date,
      customerName: customersTable.name,
      paymentMethod: salesTable.paymentMethod,
      saleTotal: salesTable.total,
      productName: productsTable.name,
      unit: productsTable.unit,
      quantity: saleItemsTable.quantity,
      unitPrice: saleItemsTable.unitPrice,
      discount: saleItemsTable.discount,
      tax: saleItemsTable.tax,
      subtotal: saleItemsTable.subtotal,
    })
    .from(salesTable)
    .innerJoin(saleItemsTable, eq(saleItemsTable.saleId, salesTable.id))
    .leftJoin(customersTable, eq(salesTable.customerId, customersTable.id))
    .leftJoin(productsTable, eq(saleItemsTable.productId, productsTable.id))
    .where(and(...conditions))
    .orderBy(salesTable.date, salesTable.id);

  res.json({
    totalRows: rows.length,
    rows: rows.map((r) => ({
      saleId: r.saleId,
      date: r.date,
      customerName: r.customerName ?? null,
      paymentMethod: r.paymentMethod,
      saleTotal: parseFloat(r.saleTotal),
      productName: r.productName ?? null,
      unit: r.unit ?? null,
      quantity: parseFloat(r.quantity),
      unitPrice: parseFloat(r.unitPrice),
      discount: parseFloat(r.discount),
      tax: parseFloat(r.tax),
      subtotal: parseFloat(r.subtotal),
    })),
  });
});

router.get("/reports/purchases", requireAuth, async (req, res): Promise<void> => {
  const { from, to } = req.query as Record<string, string>;
  if (!from || !to) { res.status(400).json({ error: "from y to requeridos" }); return; }

  const conditions = [gte(purchasesTable.date, from), lte(purchasesTable.date, to)];

  const [totals] = await db.select({
    totalPurchases: sql<string>`count(*)`,
    totalSpent: sql<string>`coalesce(sum(total::numeric), 0)`,
  }).from(purchasesTable).where(and(...conditions));

  const rows = await db.select({
    label: purchasesTable.date,
    count: sql<string>`count(*)`,
    total: sql<string>`coalesce(sum(total::numeric), 0)`,
  }).from(purchasesTable).where(and(...conditions)).groupBy(purchasesTable.date).orderBy(purchasesTable.date);

  res.json({
    totalPurchases: parseInt(totals?.totalPurchases ?? "0"),
    totalSpent: parseFloat(totals?.totalSpent ?? "0"),
    groupedData: rows.map((r) => ({ label: r.label, count: parseInt(r.count), total: parseFloat(r.total) })),
  });
});

router.get("/reports/inventory", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db.select({
    productId: productsTable.id,
    name: productsTable.name,
    unit: productsTable.unit,
    stock: productsTable.stock,
    purchasePrice: productsTable.purchasePrice,
    salePrice: productsTable.salePrice,
    stockValue: sql<string>`(stock::numeric * purchase_price::numeric)`,
  }).from(productsTable).where(eq(productsTable.active, true)).orderBy(productsTable.name);

  const totalValue = rows.reduce((s, r) => s + parseFloat(r.stockValue ?? "0"), 0);

  res.json({
    totalProducts: rows.length,
    totalValue,
    items: rows.map((r) => ({
      productId: r.productId, name: r.name, unit: r.unit,
      stock: parseFloat(r.stock), purchasePrice: parseFloat(r.purchasePrice),
      salePrice: parseFloat(r.salePrice), stockValue: parseFloat(r.stockValue ?? "0"),
    })),
  });
});

router.get("/reports/finance", requireAuth, async (req, res): Promise<void> => {
  const { from, to } = req.query as Record<string, string>;
  if (!from || !to) { res.status(400).json({ error: "from y to requeridos" }); return; }

  const [revenueRow] = await db.select({ total: sql<string>`coalesce(sum(total::numeric), 0)` })
    .from(salesTable).where(and(gte(salesTable.date, from), lte(salesTable.date, to)));

  const [purchasesRow] = await db.select({ total: sql<string>`coalesce(sum(total::numeric), 0)` })
    .from(purchasesTable).where(and(gte(purchasesTable.date, from), lte(purchasesTable.date, to)));

  const [expensesRow] = await db.select({ total: sql<string>`coalesce(sum(amount::numeric), 0)` })
    .from(expensesTable).where(and(gte(expensesTable.date, from), lte(expensesTable.date, to)));

  const totalRevenue = parseFloat(revenueRow?.total ?? "0");
  const totalPurchases = parseFloat(purchasesRow?.total ?? "0");
  const totalExpenses = parseFloat(expensesRow?.total ?? "0");
  const grossProfit = totalRevenue - totalPurchases;
  const netProfit = grossProfit - totalExpenses;

  res.json({ totalRevenue, totalExpenses, totalPurchases, grossProfit, netProfit });
});

export default router;
