# 📦 Inventory Management System

A production-style, multi-business inventory management SaaS — POS, stock & expiry tracking, procurement, customer credit, and an analytics dashboard, built with Next.js, NestJS, and PostgreSQL.


![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=next.js)
![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)

## ✨ Features

- **Dashboard & analytics** — sales and revenue trend charts (Recharts), sales summaries, profit analytics, and a tax/VAT report with CSV export
- **Point of Sale (POS)** — barcode scanning, multiple payment methods, hold/credit sales, returns & refunds, 80mm thermal receipts and A4 invoices with VAT breakdown, email receipts
- **Inventory & stock tracking** — per-store stock levels, stock movement history, manual adjustments, reorder levels, low-stock and expiring-stock endpoints with in-app notification alerts
- **Products & categories** — product images, expiry dates, multi-category assignment, bulk CSV import/export
- **Batch & expiry tracking** — stock received in batches with expiry dates and expiring-soon alerts
- **Procurement** — suppliers, purchase orders, stock receiving, and buy-on-credit (supplier payables)
- **Customers & credit** — customer records, receivables, credit/invoice tracking, and payment recording
- **Taxes** — admin-defined VAT/tax rates applied to products and shown on receipts
- **Multi-store, multi-business** — each business can run multiple stores under one account
- **Roles & auth** — JWT auth (Passport + Argon2 hashing) with OWNER / MANAGER / CASHIER / STOCK_KEEPER roles, email verification and password reset
- **Audit log** — activity trail of user actions per business
- **Super-admin panel** — separate app for platform admins: manage businesses, drill into staff/customers/sales/activity, suspend businesses, and activate/expire subscriptions
- **API docs & hardening** — Swagger docs at `/docs`, Helmet security headers, request validation (class-validator), and configurable rate limiting

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| Shop app (`web`) | Next.js 14 (App Router), React 18, TypeScript, TanStack Query, Tailwind CSS, Recharts |
| Admin panel (`admin`) | Next.js 14, React 18, TypeScript, TanStack Query, Tailwind CSS |
| API (`api`) | NestJS 10, Prisma 5, Passport JWT, Argon2, Swagger, class-validator, Throttler |
| Database | PostgreSQL 16 (Docker Compose) |

## 📁 Project Structure

```
inventory/
├── api/        # NestJS backend (port 3000, routes under /api, Swagger at /docs)
│   ├── prisma/         # Prisma schema, migrations, seed script
│   └── src/            # Feature modules: auth, business, stores, users, products,
│                       # categories, inventory, purchases, suppliers, sales,
│                       # customers, credit, taxes, reports, notifications,
│                       # audit, mail, platform (super-admin)
├── web/        # Shop-facing Next.js app (port 5173)
│   └── src/app/(app)/  # POS, inventory, products, purchases, sales, customers,
│                       # suppliers, credit, taxes, analytics, activity, settings
└── admin/      # Platform super-admin Next.js app (port 5174)
    └── src/app/(dash)/ # Businesses, drill-downs, global activity
```

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- Docker (for PostgreSQL) — or a local PostgreSQL 16 instance

### 1. Start the database

```bash
cd api
docker compose up -d
```

### 2. Set up and run the API

```bash
cd api
cp .env.example .env        # defaults match docker-compose
npm install
npm run prisma:generate
npm run prisma:migrate
npm run db:seed             # seeds platform admin + a demo business
npm run start:dev
```

The API runs at `http://localhost:3000/api` with Swagger docs at `http://localhost:3000/docs`.

Seeded logins:
- Demo business owner: `owner@demo.com` / `password123`
- Platform admin: `admin@platform.com` / `admin12345` (configurable via env)

### 3. Run the shop app

```bash
cd web
npm install
npm run dev                 # http://localhost:5173
```

### 4. Run the admin panel

```bash
cd admin
cp .env.example .env        # API_URL=http://localhost:3000
npm install
npm run dev                 # http://localhost:5174
```

### Environment variables

Each app ships a `.env.example`:

- **`api/.env`** — `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT`, `CORS_ORIGIN`, `THROTTLE_TTL`/`THROTTLE_LIMIT`, `BODY_LIMIT`, `PLATFORM_ADMIN_EMAIL`/`PLATFORM_ADMIN_PASSWORD`, and Resend email settings (`RESEND_API_KEY`, `RESEND_FROM`) for verification, password reset, and receipt emails
- **`web/.env`** — optional `API_URL` (only if the API is not on `localhost:3000`; the app proxies `/api`)
- **`admin/.env`** — `API_URL` the admin app proxies `/api` to

## 👤 About

A self-directed project by **Anil Ghimire** — [github.com/Anilghimire10](https://github.com/Anilghimire10)
