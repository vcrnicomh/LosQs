import { pgTable, text, serial, timestamp, decimal, integer } from "drizzle-orm/pg-core";
import { productsTable } from "./products";
import { usersTable } from "./users";

export const inventoryMovementsTable = pgTable("inventory_movements", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => productsTable.id),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  type: text("type", {
    enum: ["compra", "venta", "ajuste_positivo", "ajuste_negativo", "devolucion_cliente", "devolucion_proveedor", "merma"],
  }).notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 3 }).notNull(),
  stockBefore: decimal("stock_before", { precision: 10, scale: 3 }).notNull(),
  stockAfter: decimal("stock_after", { precision: 10, scale: 3 }).notNull(),
  reason: text("reason"),
  reference: text("reference"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
