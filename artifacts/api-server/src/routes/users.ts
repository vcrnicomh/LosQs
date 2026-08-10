import { Router } from "express";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router = Router();

router.get("/users", requireAuth, requireRole("admin"), async (_req, res): Promise<void> => {
  const rows = await db.select({
    id: usersTable.id, username: usersTable.username, name: usersTable.name,
    role: usersTable.role, active: usersTable.active, createdAt: usersTable.createdAt,
  }).from(usersTable).orderBy(usersTable.name);
  res.json(rows);
});

router.post("/users", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const { username, password, name, role } = req.body as { username?: string; password?: string; name?: string; role?: string };
  if (!username || !password || !name || !role) {
    res.status(400).json({ error: "Todos los campos son requeridos" });
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const [row] = await db.insert(usersTable).values({ username, passwordHash, name, role: role as any }).returning();
  res.status(201).json({ id: row.id, username: row.username, name: row.name, role: row.role, active: row.active, createdAt: row.createdAt });
});

router.put("/users/:id", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const { name, role, password, active } = req.body as { name?: string; role?: string; password?: string; active?: boolean };

  const updates: any = {};
  if (name) updates.name = name;
  if (role) updates.role = role;
  if (active !== undefined) updates.active = active;
  if (password) updates.passwordHash = await bcrypt.hash(password, 12);

  const [row] = await db.update(usersTable).set(updates).where(eq(usersTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json({ id: row.id, username: row.username, name: row.name, role: row.role, active: row.active, createdAt: row.createdAt });
});

router.delete("/users/:id", requireAuth, requireRole("admin"), async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  const [row] = await db.update(usersTable).set({ active: false }).where(eq(usersTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "No encontrado" }); return; }
  res.json({ id: row.id, username: row.username, name: row.name, role: row.role, active: row.active, createdAt: row.createdAt });
});

export default router;
