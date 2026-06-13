# Tech Stack — Inventory Management App

**Architecture:** One backend API (single source of truth) consumed by multiple
clients. Web app first, native mobile app later — both call the same API.

```
                  ┌────────────────────────┐
   Web (React) ──▶│                        │
                  │   NestJS REST API      │──▶  PostgreSQL (via Prisma)
 Mobile (RN) ───▶│   (TypeScript, JWT)    │
   (later)        └────────────────────────┘
```

---

## Backend

| Concern | Choice | Notes |
|---|---|---|
| Framework | **NestJS** (TypeScript) | Modular: one module per feature (auth, products, stock, sales, purchases, suppliers, reports). |
| ORM / DB access | **Prisma** | Typed queries + migrations. |
| Database | **PostgreSQL** | Relational — fits products↔stock↔sales↔suppliers and reporting. |
| Auth | **JWT** via `@nestjs/passport` + `@nestjs/jwt` | Access + refresh tokens. |
| Password hashing | **bcrypt** or **argon2** | Never store plaintext. |
| Authorization (roles) | **Guards + custom `@Roles()` decorator** | Owner / Manager / Cashier / Stock Keeper. |
| Validation | **class-validator + DTOs** | Validate every request body. |
| API docs | **Swagger** (`@nestjs/swagger`) | Auto docs — useful when the mobile app consumes the API. |
| Config | **`@nestjs/config`** + `.env` | DB URL, JWT secret, etc. |

### Suggested backend module layout
```
src/
  auth/          # login, register, JWT, guards, roles
  users/         # user CRUD, roles
  stores/        # multi-store support (start with one)
  products/      # products + categories
  inventory/     # stock levels, adjustments, movements, low-stock
  purchases/     # suppliers, stock-in / purchase orders
  sales/         # POS, invoices, returns
  reports/       # dashboard + reports (read-heavy queries)
  common/        # shared guards, decorators, interceptors, filters
  prisma/        # PrismaService + schema
```

---

## Frontend (Web)

| Concern | Choice | Notes |
|---|---|---|
| Framework | **React + Vite + TypeScript** | Fast dev; skills transfer to React Native. |
| Styling / UI | **Tailwind CSS + shadcn/ui** | Clean, responsive (works on counter tablets). |
| Server data | **TanStack Query** | Caching/refetching for live stock & sales. |
| Routing | **React Router** | |
| Forms | **React Hook Form + Zod** | Typed validation, mirrors backend DTOs. |
| HTTP client | **Axios** (or fetch) | Attach JWT, handle refresh. |

---

## Mobile (Phase 2 — after first clients)

| Concern | Choice | Notes |
|---|---|---|
| Framework | **React Native (Expo)** | Reuses React + TypeScript; calls the same NestJS API. |
| Native extras | barcode scanning, Bluetooth thermal printing | Available as Expo/RN plugins when needed. |

---

## Why this stack

- **One language (TypeScript) end to end** — fewer context switches, shared types
  possible between API and clients.
- **You own the backend** — full control over inventory logic, reports, and how
  thermal printing is wired in later (see `FEATURES.md` §5a).
- **Clean web → mobile path** — React knowledge carries to React Native; the API
  doesn't change, the app is just another client.
- **Relational DB + Prisma** — strong fit for stock/sales integrity and reporting.

---

## Tooling / dev setup

- **Package manager:** pnpm or npm.
- **Local Postgres:** Docker (`docker compose` with a `postgres` service) for an
  easy, reproducible DB.
- **Migrations:** `prisma migrate`.
- **Lint/format:** ESLint + Prettier.
- **Env files:** `.env` (never commit secrets).
- **Monorepo (optional):** keep `api/`, `web/`, and future `mobile/` in one repo
  for shared types and easier coordination.
