import { Router } from "express";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import {
  ipLoginRateLimit,
  isLockedOut,
  reserveAttempt,
  clearFailedAttempts,
  MAX_ATTEMPTS,
} from "../middlewares/loginRateLimit";

const router = Router();

function buildLockoutMessage(remaining: number): string {
  if (remaining <= 0) {
    return "Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intente de nuevo en 15 minutos.";
  }
  return `Credenciales inválidas. ${remaining} intento${remaining === 1 ? "" : "s"} restante${remaining === 1 ? "" : "s"} antes de bloquear la cuenta.`;
}

router.post(
  "/auth/login",
  ipLoginRateLimit,
  async (req, res): Promise<void> => {
    // Validate that both fields are non-empty strings before any string
    // operations (e.g. .length, .toLowerCase). A TypeScript cast alone does
    // not protect against malformed JSON bodies at runtime.
    const { username, password } = req.body as Record<string, unknown>;

    if (typeof username !== "string" || typeof password !== "string" ||
        username.length === 0 || password.length === 0) {
      res.status(400).json({ error: "Usuario y contraseña requeridos" });
      return;
    }

    // Reject payloads with an excessively long username before any further
    // processing; this mirrors the cap enforced inside loginRateLimit.ts.
    if (username.length > 128) {
      res.status(400).json({ error: "Usuario o contraseña inválidos" });
      return;
    }

    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";

    // ── ATOMIC GUARD ────────────────────────────────────────────────────────
    // isLockedOut() and reserveAttempt() are both synchronous and MUST be
    // called before any `await`.  Because JavaScript is single-threaded,
    // nothing else can execute between these two calls, making the
    // check-and-increment atomic within one event-loop tick.
    // This prevents concurrent requests from all slipping past a count of 4
    // and making more than MAX_ATTEMPTS guesses.
    if (isLockedOut(username)) {
      res.status(429).json({ error: buildLockoutMessage(0) });
      return;
    }

    // Reserve the attempt slot now (synchronously).  If credentials turn out
    // to be valid we clear the counter; if not, the slot stays counted.
    const attemptCount = reserveAttempt(username, ip);
    const remaining = Math.max(0, MAX_ATTEMPTS - attemptCount);
    // ── END ATOMIC GUARD ─────────────────────────────────────────────────────

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.username, username));

    if (!user || !user.active) {
      res.status(401).json({ error: buildLockoutMessage(remaining) });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res
        .status(401)
        .json({ error: buildLockoutMessage(remaining) });
      return;
    }

    // Successful login – clear accumulated failures.
    clearFailedAttempts(username);

    req.session.userId = user.id;
    req.session.userRole = user.role;
    req.session.userName = user.name;

    res.json({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        active: user.active,
        createdAt: user.createdAt,
      },
    });
  },
);

router.post("/auth/logout", (req, res): void => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.session.userId!));
  if (!user) {
    res.status(401).json({ error: "No autorizado" });
    return;
  }
  res.json({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  });
});

export default router;
