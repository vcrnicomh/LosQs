import { pgTable, text, serial, timestamp, decimal, integer } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const cajaSessionsTable = pgTable("caja_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  initialBalance: decimal("initial_balance", { precision: 10, scale: 2 }).notNull(),
  finalBalance: decimal("final_balance", { precision: 10, scale: 2 }),
  countedBalance: decimal("counted_balance", { precision: 10, scale: 2 }),
  difference: decimal("difference", { precision: 10, scale: 2 }),
  cashSales: decimal("cash_sales", { precision: 10, scale: 2 }),
  cardSales: decimal("card_sales", { precision: 10, scale: 2 }),
  transferSales: decimal("transfer_sales", { precision: 10, scale: 2 }),
  totalSales: decimal("total_sales", { precision: 10, scale: 2 }),
  status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
});

export const cajaMovementsTable = pgTable("caja_movements", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").notNull().references(() => cajaSessionsTable.id),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  type: text("type", { enum: ["ingreso", "egreso", "venta", "retiro"] }).notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  balanceBefore: decimal("balance_before", { precision: 10, scale: 2 }).notNull(),
  balanceAfter: decimal("balance_after", { precision: 10, scale: 2 }).notNull(),
  concept: text("concept").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
