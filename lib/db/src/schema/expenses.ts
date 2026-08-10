import { pgTable, text, serial, timestamp, decimal, integer, date } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { expenseCategoriesTable } from "./expenseCategories";

export const expensesTable = pgTable("expenses", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull(),
  categoryId: integer("category_id").notNull().references(() => expenseCategoriesTable.id),
  description: text("description").notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  paymentMethod: text("payment_method", { enum: ["efectivo", "tarjeta", "transferencia"] }).notNull().default("efectivo"),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
