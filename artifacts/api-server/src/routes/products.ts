import { Router } from "express";
import { eq, and, or, ilike, sql } from "drizzle-orm";
import { db, productsTable, categoriesTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/products", requireAuth, async (req, res): Promise<void> => {
  const { search, barcode, categoryId, active } = req.query as Record<string, string>;

  // Exact barcode lookup — used by the mobile POS scanner.
  // Returns the single matching active product or 404; never falls back to fuzzy search.
  if (barcode) {
    const [row] = await db
      .select({
        id: productsTable.id, sku: productsTable.sku, barcode: productsTable.barcode,
        name: productsTable.name, description: productsTable.description,
        categoryId: productsTable.categoryId, categoryName: categoriesTable.name,
        brand: productsTable.brand, unit: productsTable.unit,
        purchasePrice: productsTable.purchasePrice, salePrice: productsTable.salePrice,
        stock: productsTable.stock, minStock: productsTable.minStock, maxStock: productsTable.maxStock,
        taxPct: productsTable.taxPct, imageUrl: productsTable.imageUrl,
        active: productsTable.active, createdAt: productsTable.createdAt, updatedAt: productsTable.updatedAt,
      })
      .from(productsTable)
      .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
      .where(and(eq(productsTable.barcode, barcode), eq(productsTable.active, true)));
    if (!row) { res.status(404).json({ error: "Código de barras no encontrado" }); return; }
    res.json(formatProductJoined(row));
    return;
  }

  const conditions = [];
  if (search) {
    conditions.push(or(ilike(productsTable.name, `%${search}%`), ilike(productsTable.sku, `%${search}%`), ilike(productsTable.barcode, `%${search}%`)));
  }
  if (categoryId) conditions.push(eq(productsTable.categoryId, parseInt(categoryId, 10)));
  if (active !== undefined) conditions.push(eq(productsTable.active, active === "true"));

  const rows = await db
    .select({
      id: productsTable.id,
      sku: productsTable.sku,
      barcode: productsTable.barcode,
      name: productsTable.name,
      description: productsTable.description,
      categoryId: productsTable.categoryId,
      categoryName: categoriesTable.name,
      brand: productsTable.brand,
      unit: productsTable.unit,
      purchasePrice: productsTable.purchasePrice,
      salePrice: productsTable.salePrice,
      stock: productsTable.stock,
      minStock: productsTable.minStock,
      maxStock: productsTable.maxStock,
      taxPct: productsTable.taxPct,
      imageUrl: productsTable.imageUrl,
      active: productsTable.active,
      createdAt: productsTable.createdAt,
      updatedAt: productsTable.updatedAt,
    })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(productsTable.name);

  res.json(rows.map(formatProductJoined));
});

router.post("/products", requireAuth, async (req, res): Promise<void> => {
  const body = req.body as any;
  if (!body.sku || !body.name || !body.categoryId) {
    res.status(400).json({ error: "SKU, nombre y categoría requeridos" });
    return;
  }
  const [row] = await db.insert(productsTable).values({
    sku: body.sku,
    barcode: body.barcode ?? null,
    name: body.name,
    description: body.description ?? null,
    categoryId: parseInt(body.categoryId, 10),
    brand: body.brand ?? null,
    unit: body.unit ?? "pieza",
    purchasePrice: String(body.purchasePrice ?? "0"),
    salePrice: String(body.salePrice ?? "0"),
    stock: String(body.stock ?? "0"),
    minStock: String(body.minStock ?? "0"),
    maxStock: String(body.maxStock ?? "9999"),
    taxPct: String(body.taxPct ?? "16"),
    imageUrl: body.imageUrl ?? null,
    active: body.active ?? true,
  }).returning();
  res.status(201).json(formatProduct(row));
});

router.get("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [row] = await db
    .select({
      id: productsTable.id, sku: productsTable.sku, barcode: productsTable.barcode,
      name: productsTable.name, description: productsTable.description,
      categoryId: productsTable.categoryId, categoryName: categoriesTable.name,
      brand: productsTable.brand, unit: productsTable.unit,
      purchasePrice: productsTable.purchasePrice, salePrice: productsTable.salePrice,
      stock: productsTable.stock, minStock: productsTable.minStock, maxStock: productsTable.maxStock,
      taxPct: productsTable.taxPct, imageUrl: productsTable.imageUrl,
      active: productsTable.active, createdAt: productsTable.createdAt, updatedAt: productsTable.updatedAt,
    })
    .from(productsTable)
    .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(eq(productsTable.id, id));
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json(formatProductJoined(row));
});

router.put("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const body = req.body as any;
  const [row] = await db.update(productsTable).set({
    sku: body.sku,
    barcode: body.barcode ?? null,
    name: body.name,
    description: body.description ?? null,
    categoryId: parseInt(body.categoryId, 10),
    brand: body.brand ?? null,
    unit: body.unit,
    purchasePrice: String(body.purchasePrice),
    salePrice: String(body.salePrice),
    stock: String(body.stock),
    minStock: String(body.minStock),
    maxStock: String(body.maxStock),
    taxPct: String(body.taxPct),
    imageUrl: body.imageUrl ?? null,
    active: body.active ?? true,
  }).where(eq(productsTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json(formatProduct(row));
});

router.delete("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [row] = await db.update(productsTable).set({ active: false }).where(eq(productsTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json(formatProduct(row));
});

function formatProduct(p: typeof productsTable.$inferSelect) {
  return {
    id: p.id, sku: p.sku, barcode: p.barcode ?? null, name: p.name,
    description: p.description ?? null, categoryId: p.categoryId, categoryName: null,
    brand: p.brand ?? null, unit: p.unit, purchasePrice: parseFloat(p.purchasePrice),
    salePrice: parseFloat(p.salePrice), stock: parseFloat(p.stock),
    minStock: parseFloat(p.minStock), maxStock: parseFloat(p.maxStock),
    taxPct: parseFloat(p.taxPct), imageUrl: p.imageUrl ?? null,
    active: p.active, createdAt: p.createdAt, updatedAt: p.updatedAt,
  };
}

function formatProductJoined(p: any) {
  return {
    id: p.id, sku: p.sku, barcode: p.barcode ?? null, name: p.name,
    description: p.description ?? null, categoryId: p.categoryId, categoryName: p.categoryName ?? null,
    brand: p.brand ?? null, unit: p.unit, purchasePrice: parseFloat(p.purchasePrice),
    salePrice: parseFloat(p.salePrice), stock: parseFloat(p.stock),
    minStock: parseFloat(p.minStock), maxStock: parseFloat(p.maxStock),
    taxPct: parseFloat(p.taxPct), imageUrl: p.imageUrl ?? null,
    active: p.active, createdAt: p.createdAt, updatedAt: p.updatedAt,
  };
}

export default router;
