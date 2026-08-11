import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { usersTable, categoriesTable, expenseCategoriesTable, customersTable } from "@workspace/db";
import { eq, count } from "drizzle-orm";
import { logger } from "./logger";

export async function seedIfEmpty() {
  try {
    // Check if any users exist
    const [{ value: userCount }] = await db
      .select({ value: count() })
      .from(usersTable);

    if (Number(userCount) === 0) {
      logger.info("No users found — running first-time seed");

      // Use the supplied password, or generate a cryptographically random one.
      // Never fall back to a well-known default.
      const adminPassword =
        process.env.ADMIN_PASSWORD ?? crypto.randomBytes(16).toString("hex");

      const hash = await bcrypt.hash(adminPassword, 10);
      await db.insert(usersTable).values({
        username: "admin",
        passwordHash: hash,
        name: "Administrador",
        role: "admin",
        active: true,
      });

      if (!process.env.ADMIN_PASSWORD) {
        // Only shown once at first boot when no ADMIN_PASSWORD env var is set.
        // Set ADMIN_PASSWORD before deploying to avoid this log.
        logger.warn(
          { adminPassword },
          "ADMIN_PASSWORD not set — generated a one-time admin password. " +
            "Record it now; it will not be shown again."
        );
      } else {
        logger.info("First-time seed complete — admin account created.");
      }

      // Product categories
      const categories = [
        "Lácteos", "Quesos", "Embutidos", "Crema",
        "Yogur", "Leche", "Mantequilla", "Bebidas", "Abarrotes", "Otros",
      ];
      for (const name of categories) {
        await db
          .insert(categoriesTable)
          .values({ name, active: true })
          .onConflictDoNothing();
      }

      // Expense categories
      const expCats = [
        "Renta", "Luz", "Agua", "Internet",
        "Transporte", "Sueldos", "Mantenimiento", "Compras menores", "Otros",
      ];
      for (const name of expCats) {
        await db
          .insert(expenseCategoriesTable)
          .values({ name })
          .onConflictDoNothing();
      }

      // Default customer for quick POS sales
      await db
        .insert(customersTable)
        .values({ name: "Público en general", active: true })
        .onConflictDoNothing();

      logger.info("First-time seed complete.");
    }
  } catch (err) {
    // Non-fatal: log and continue. The app can still run; an admin can be
    // created manually if seeding fails (e.g. schema not yet migrated).
    logger.error({ err }, "Seed failed — continuing anyway");
  }
}
