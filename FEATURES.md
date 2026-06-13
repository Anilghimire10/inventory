# Inventory Management App — MVP Feature Specification

> A lean, multi-business inventory system. Built so a **grocery store**, a
> **pharmacy**, or a **general retail/wholesale** business can all run on the
> same core. Anything pharmacy- or grocery-specific is marked so you can ship
> the core first and switch the extras on per business type.

**Legend**
- 🟢 **Core MVP** — build this first, every business needs it.
- 🔵 **Phase 2** — valuable, but ship after the core works.
- 🏥 **Pharmacy** — turn on for pharmacies.
- 🛒 **Grocery** — turn on for grocery/fresh-food stores.

---

## 1. Authentication & User Management 🟢

The front door. Keep it simple but secure.

- **Sign up / Log in** with email + password.
- **Password hashing** (bcrypt/argon2) — never store plain passwords.
- **Forgot password / reset** via email link or OTP.
- **JWT or session-based auth** to keep users logged in.
- **Logout** and "log out of all devices".
- **Email verification** on signup (🔵 can defer).
- **Multi-business / store support** — one account can own one or more stores
  (start with a single store, design the schema to allow more later).

### Roles & Permissions (Role-Based Access Control)
| Role | Can do |
|------|--------|
| **Owner / Admin** | Everything: settings, users, reports, delete data |
| **Manager** | Manage products, stock, view reports, no billing/user control |
| **Cashier / Staff** | Record sales, view stock, no price/cost edits |
| **Stock Keeper** | Add/adjust stock, receive purchases |

- Each screen/action checks the user's role before allowing it.
- **Activity log** — who changed what and when (🔵 but very useful for trust).

---

## 2. Product / Item Management 🟢

The heart of the app.

- **Add / edit / delete products** with:
  - Name, description, image (🔵 optional)
  - **SKU** (internal code) and **Barcode** (EAN/UPC)
  - **Category** (e.g. Beverages, Antibiotics, Cleaning)
  - **Brand / Manufacturer**
  - **Unit of measure** (piece, kg, litre, box, strip, pack)
  - **Cost price** (what you pay) and **Selling price** (what you charge)
  - **Tax rate** (VAT/GST per item)
- **Categories & subcategories** — create, edit, organize.
- **Search & filter** products by name, SKU, barcode, category.
- **Barcode scanning** — scan to find/add a product (phone camera or USB scanner). 🔵
- **Product variants** (size, color, flavor) — 🔵 keep flat for MVP if possible.
- **Bulk import via CSV/Excel** — load an existing catalog fast. 🔵
- **Pack/unit conversion** — buy by carton, sell by piece (e.g. 1 box = 24 units). 🛒🏥

---

## 3. Stock / Inventory Control 🟢

Knowing how much you have, where, and when to reorder.

- **Current stock quantity** per product, updated automatically on sale/purchase.
- **Stock adjustments** — manual increase/decrease with a **reason**
  (damage, theft, count correction, expired).
- **Low-stock alerts** — set a **reorder level / minimum quantity** per product;
  flag items that need restocking.
- **Out-of-stock indicator**.
- **Stock movement history** — every in/out logged (audit trail).
- **Stock take / physical count** — reconcile system vs. real shelf count. 🔵
- **Multi-location / warehouse stock** — track quantity per store/warehouse. 🔵

### Expiry & Batch Tracking 🏥🛒
Critical for pharmacy, important for grocery (perishables).
- **Batch / lot number** per stock-in.
- **Expiry date** per batch.
- **Expiry alerts** — items expiring in X days.
- **FEFO** (First-Expired-First-Out) suggestion when selling.
- **Block/warn on selling expired stock.**

---

## 4. Purchases / Procurement 🟢

Getting stock in the door.

- **Suppliers / Vendors** — add and manage (name, contact, address).
- **Purchase Orders (PO)** — create an order to a supplier. 🔵
- **Goods Received / Stock-in** — record received items; stock goes up automatically.
- **Record purchase cost** — updates cost price / average cost.
- **Purchase history** per supplier and per product.
- **Supplier payments / dues** — track what you owe. 🔵

---

## 5. Sales / Billing (Point of Sale) 🟢

Where money is made.

- **Create a sale / invoice** — add items by search or barcode scan.
- **Auto-reduce stock** on each sale.
- **Quantity, discount (per item & per bill), and tax** calculation.
- **Multiple payment methods** — cash, card, mobile/UPI, mixed.
- **Receipt generation** — print or share (PDF) with store details.
- **Sales history** — list, search, view, and reprint past sales.
- **Returns / refunds** — return items, restock, adjust totals.
- **Hold / park a sale** — pause a cart and resume later. 🔵
- **Customer attached to sale** (optional, for history/loyalty). 🔵

### Pharmacy extras 🏥
- **Prescription reference** field on a sale.
- **Flag prescription-required (Rx) medicines** and warn at checkout.

---

## 5a. Receipt Printing — Thermal (ESC/POS) 🟢

The app prints receipts to **thermal printers**. Chosen connection for now:
**Network / Wi-Fi (IP) printers** — each printer has its own IP address, so no
software needs to be installed on individual counter PCs/tablets.

### How it works
A web browser **cannot open raw TCP sockets**, and thermal printers don't accept
normal "document" printing — they speak **ESC/POS** (raw byte commands). So:

1. **Frontend** builds the sale and sends it to the backend.
2. **Backend (or a small local print agent)** generates the ESC/POS byte stream
   and sends it directly to the printer at **`PRINTER_IP:9100`** (the standard
   raw/JetDirect printing port).
3. Printer prints and cuts the paper.

```
[ Web App ] --HTTP--> [ Backend / Print Service ] --TCP 9100--> [ Thermal Printer @ IP ]
```

### What to build
- **Printer settings** — store the printer's **IP address + port (9100)** per
  store/counter in Settings (Section 8). Allow multiple printers later. 🔵
- **ESC/POS receipt builder** — use a library instead of writing raw bytes:
  - Node.js: `node-thermal-printer` (has built-in network/IP support) or
    `esc-pos-encoder`.
- **Receipt layout** — store header (name, address, tax ID), line items
  (qty × name × price), discounts, tax, total, payment method, footer/thank-you,
  optional **barcode/QR** (e.g. invoice number), then the **paper-cut** command.
- **Receipt width** — design for **80mm** (common) or **58mm** rolls; make it a setting.
- **"Test print" button** in Settings to verify the printer IP/connection. 🟢
- **Reprint** — reprint the last/any past receipt from sales history.
- **Graceful failure** — if the printer is offline/unreachable, still save the
  sale and show a clear error + "retry print" (never block a sale on a printer).

### Notes for later
- **Where the print code runs:** if all printers are reachable from your server,
  the backend can print directly. If printers live on a shop's **local network
  only** (typical), run a **tiny local print agent** at the shop that receives the
  job from your backend and forwards it to the LAN printer.
- **Native app phase:** the same ESC/POS receipt logic carries over; you can also
  add **Bluetooth thermal printing** via a native plugin then. 🔵

---

## 6. Customers (CRM-lite) 🔵

- Add customers (name, phone, email).
- Purchase history per customer.
- **Credit / due balance** (sell on account, track outstanding). Common in local shops.
- Basic loyalty points (Phase 2+).

---

## 7. Reports & Dashboard 🟢

Turn data into decisions.

### Dashboard (home screen)
- Today's sales total & number of transactions.
- Low-stock count.
- Expiring-soon count. 🏥🛒
- Top-selling products.
- Total inventory value.

### Reports 🔵 (start with 2–3, expand later)
- **Sales report** — by day/week/month, by product, by category.
- **Stock report** — current stock & valuation.
- **Purchase report**.
- **Profit report** — revenue − cost.
- **Expiry report**. 🏥🛒
- **Low-stock / reorder report**.
- **Export to CSV/PDF**.

---

## 8. Settings & Configuration 🟢

- **Store profile** — name, logo, address, phone, tax ID.
- **Currency & tax settings** (VAT/GST rate, tax-inclusive vs. exclusive).
- **Business type selector** — Grocery / Pharmacy / Other → toggles relevant
  features (expiry tracking, Rx flags, etc.).
- **Receipt customization** — header/footer text. 🔵
- **Thermal printer settings** — printer **IP address + port (9100)**, paper
  width (80mm/58mm), and a **"Test print"** button. (See Section 5a.)
- **Units of measure** management.
- **Backup / data export**. 🔵

---

## 9. Notifications & Alerts 🔵

- In-app alerts for: low stock, expiring items, out of stock.
- Email/SMS/push for critical alerts (Phase 2).

---

## 10. Non-Functional / Technical Foundations 🟢

Not "features" users see, but the MVP needs them.

- **Responsive UI** — works on desktop and mobile/tablet (POS often on tablet).
- **Input validation** everywhere (prices ≥ 0, no negative stock, etc.).
- **Search that's fast** — index SKU/barcode/name.
- **Data backup** strategy.
- **Audit timestamps** — `created_at` / `updated_at` on records.
- **Soft delete** — don't hard-delete products/sales (keep history).
- **Offline-friendly POS** — 🔵 nice for shops with poor internet.

---

## Suggested MVP Build Order (ship in this sequence)

1. **Auth + Roles** (Section 1)
2. **Products + Categories** (Section 2)
3. **Stock control + low-stock alerts** (Section 3)
4. **Purchases / Stock-in + Suppliers** (Section 4)
5. **Sales / POS + Receipts** (Section 5)
6. **Dashboard + basic reports** (Section 7)
7. **Settings + business-type toggles** (Section 8)
8. Then layer in: Expiry/Batch 🏥🛒, Customers/Credit, advanced reports, notifications.

---

## Business-Type Cheat Sheet

| Feature | Grocery 🛒 | Pharmacy 🏥 | Other / General |
|---|:---:|:---:|:---:|
| Barcode scanning | ✅ | ✅ | ✅ |
| Expiry & batch tracking | ✅ | ✅✅ (must) | optional |
| Prescription (Rx) flags | — | ✅ | — |
| Pack ↔ unit conversion | ✅ | ✅ (strips/tablets) | optional |
| Weighed items (kg) | ✅ | rare | optional |
| Customer credit/dues | ✅ | ✅ | ✅ |
| Fast checkout / POS | ✅✅ | ✅ | ✅ |

---

*Keep the MVP focused: the green 🟢 items above are a complete, sellable product.
Everything else is a roadmap.*
