import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, categoriesTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.get("/categories", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db.select().from(categoriesTable).orderBy(categoriesTable.name);
  res.json(rows);
});

router.post("/categories", requireAuth, async (req, res): Promise<void> => {
  const { name, description, active } = req.body as { name?: string; description?: string; active?: boolean };
  if (!name) { res.status(400).json({ error: "Nombre requerido" }); return; }

  const [row] = await db.insert(categoriesTable).values({ name, description, active: active ?? true }).returning();
  res.status(201).json(row);
});

router.get("/categories/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [row] = await db.select().from(categoriesTable).where(eq(categoriesTable.id, id));
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json(row);
});

router.put("/categories/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const { name, description, active } = req.body as { name?: string; description?: string; active?: boolean };
  if (!name) { res.status(400).json({ error: "Nombre requerido" }); return; }

  const [row] = await db.update(categoriesTable).set({ name, description, active }).where(eq(categoriesTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json(row);
});

router.delete("/categories/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  await db.delete(categoriesTable).where(eq(categoriesTable.id, id));
  res.sendStatus(204);
});

export default router;
