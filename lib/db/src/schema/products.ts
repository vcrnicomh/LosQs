import { pgTable, text, serial, timestamp, boolean, decimal, integer } from "drizzle-orm/pg-core";
import { categoriesTable } from "./categories";

export const productsTable = pgTable("products", {
  id: serial("id").primaryKey(),
  sku: text("sku").notNull().unique(),
  barcode: text("barcode"),
  name: text("name").notNull(),
  description: text("description"),
  categoryId: integer("category_id").notNull().references(() => categoriesTable.id),
  brand: text("brand"),
  unit: text("unit", { enum: ["pieza", "kilogramo", "gramo", "litro", "mililitro", "caja", "paquete"] }).notNull().default("pieza"),
  purchasePrice: decimal("purchase_price", { precision: 10, scale: 2 }).notNull().default("0"),
  salePrice: decimal("sale_price", { precision: 10, scale: 2 }).notNull().default("0"),
  stock: decimal("stock", { precision: 10, scale: 3 }).notNull().default("0"),
  minStock: decimal("min_stock", { precision: 10, scale: 3 }).notNull().default("0"),
  maxStock: decimal("max_stock", { precision: 10, scale: 3 }).notNull().default("9999"),
  taxPct: decimal("tax_pct", { precision: 5, scale: 2 }).notNull().default("16"),
  imageUrl: text("image_url"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});
