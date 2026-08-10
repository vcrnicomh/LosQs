# Sistema de Control para Cremería

A complete dairy store management system for small and medium businesses. Handles POS sales, inventory, purchases, customers, suppliers, cash register sessions, expenses, and financial reports with role-based access.

## Run & Operate

- `pnpm --filter @workspace/cremeria run dev` — run the frontend (port auto-assigned)
- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `SESSION_SECRET` — session signing key

## Default Login

- **Username:** `admin`
- **Password:** `admin123`
- **Role:** Administrador (full access)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite, TanStack Query, wouter, Recharts, shadcn/ui, Tailwind CSS v4
- API: Express 5 + express-session + connect-pg-simple
- DB: PostgreSQL + Drizzle ORM
- Auth: Session-based (bcryptjs password hashing, PostgreSQL session store)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — single source of truth for all API contracts
- `lib/db/src/schema/` — Drizzle table definitions (users, products, categories, suppliers, customers, purchases, sales, inventory_movements, caja_sessions, caja_movements, expenses, expense_categories)
- `artifacts/api-server/src/routes/` — Express route handlers (auth, dashboard, categories, products, inventory, suppliers, customers, purchases, sales, caja, expenses, users, reports)
- `artifacts/cremeria/src/` — React frontend (pages, components, auth context)

## Modules

| Module | Description |
|--------|-------------|
| Dashboard | KPI cards + 7-day sales chart + top products + low-stock alerts |
| POS (`/pos`) | Fast product search, cart, payment modal with change calculation |
| Products | Full CRUD with SKU, barcode, unit (pieza/kg/litro/etc), stock levels |
| Categories | CRUD for product categories |
| Inventory | Movement log (compra/venta/ajuste/merma) + manual adjustment |
| Purchases | Create purchases with line items — auto-updates inventory |
| Sales | Sales history; POS auto-creates sales |
| Customers | CRUD + purchase history; "Público en general" default |
| Suppliers | CRUD + purchase history |
| Caja | Open/close cash sessions; manual movements; reconciliation |
| Expenses | Record business expenses by category |
| Reports | Sales, Purchases, Inventory valuation, Finance (P&L) |
| Users | Admin-only user management with roles |

## Roles

- **admin** — full access to all modules including user management
- **encargado** — access to sales, purchases, inventory, customers, suppliers, caja
- **cajero** — POS, product lookup, customer lookup, caja

## Architecture decisions

- Session-based auth (not JWT) — simpler for a LAN/intranet store system where the server controls session invalidation
- `decimal` columns for all monetary values — never float, avoids rounding errors
- Inventory movements recorded automatically on every purchase and sale (transactional pattern via sequential awaits)
- Products soft-deleted (active=false) to preserve historical movement records
- `Público en general` customer seeded at startup for quick POS sales without a customer record

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- After OpenAPI spec changes, always run `pnpm --filter @workspace/api-spec run codegen` before touching frontend code
- `type: integer` in OpenAPI causes orval to emit `zod.int()` (Zod v4 API) — use `type: number` instead since project uses Zod v3
- Drizzle decimal columns return strings — always `parseFloat()` before sending to the client
- `pnpm --filter @workspace/db run push` for schema changes; production schema is managed by Replit Publish flow
