# Brewbean's Coffee Brewery — Oracle PL/SQL + Express + React

Full-stack Oracle Database course application built with:
- **Oracle PL/SQL**: 9 modular packages (`PKG_UTIL`, `PKG_LOOKUP`, `PKG_CATALOG`, `PKG_BASKET`, `PKG_INVENTORY`, `PKG_CHECKOUT`, `PKG_ORDERS`, `PKG_SECURITY`, `PKG_REPORTS`), 2 row triggers, 10 standalone wrappers, and database-driven config/lookup/report tables (`BB_CONFIG`, `BB_LOOKUP_REGISTRY`, `BB_REPORT_CONFIG`).
- **Node.js + Express + `oracledb`**: Thin generic API calling package procedures via bind variables and streaming `SYS_REFCURSOR` results.
- **React + Vite**: Coffee-themed storefront and staff dashboard driven by dynamic lookups and reports.

---

## Quick Start

1. Copy `.env.example` to `.env` and fill in your Oracle credentials (`DB_USER`, `DB_PASSWORD`, `DB_CONNECT_STRING`).
2. Install dependencies:
   ```bash
   npm install
   npm --prefix client install
   ```
3. Start both the Express API (`http://localhost:3000`, automatically initializing tables & PL/SQL packages if missing) and the React frontend (`http://localhost:5173`) together:
   ```bash
   npm run dev
   ```
   *(Use `npm run api:dev` or `npm run client:dev` if you prefer to run either process separately.)*
4. Open `http://localhost:5173` (API health check: `http://localhost:3000/api/v1/status`).

---

## Demo Accounts

Staff usernames are configured in `BB_CONFIG` (`STAFF_USERNAMES = 'Crackj,MaryS'`) and can be overridden in `.env` with `STAFF_USERNAMES=...`.

| Role | Username | Password | Shopper ID | Notes |
| --- | --- | --- | --- | --- |
| Staff | `Crackj` | `flyby` | `21` | Has active promo `B` (5%) for current month |
| Staff | `MaryS` | `pupper` | `22` | Has active promo `B` (5%) for current month |
| Shopper | `rat55` | `kile` | `23` | Standard shopper account |
| No Login | *(blank)* | *(blank)* | `27` | Used to verify login rejection |

---

## SQL Developer Scripts (`sql/`)

Run from the `sql/` directory in SQL Developer (`F5`):
- `sql/install-all.sql`: Creates all tables, views, sequences, seed data, 9 packages, 2 triggers, and 10 standalone wrappers, populates `BB_PROD_SALES`, and checks `user_errors` / `user_objects`.
- `sql/reset-all.sql`: Runs `sql/drop-db.sql` followed by `sql/install-all.sql` for a clean demo reset.
- `sql/test-all.sql`: Executes all 9 required assignment test values and the hostile dynamic SQL check in SQL Developer.

---

## Cursor Plan Showcase

| Cursor Type | Package / Procedure | Purpose |
| --- | --- | --- |
| Explicit (`OPEN` / `FETCH` / `CLOSE` / `%NOTFOUND`) | `PKG_BASKET.CHECK_BASKET_STOCK_SP` | Evaluates stock per product in a basket |
| Cursor `FOR` loop | `PKG_CHECKOUT.CHECKOUT_SP`, `PKG_REPORTS.SALES_SUMMARY_SP` | Iterates basket items and sales rows |
| Parameterised cursor | `PKG_REPORTS.SPENDING_REPORT_SP` (`c_shopper_spend(cp_idshopper)`) | Reused for one shopper or all shoppers |
| `FOR UPDATE` + `WHERE CURRENT OF` | `PKG_CHECKOUT.CHECKOUT_SP`, `PKG_INVENTORY.RECEIVE_STOCK_SP` | Row-level locking for concurrency safety |
| `SYS_REFCURSOR` OUT | `PKG_LOOKUP`, `PKG_CATALOG`, `PKG_BASKET`, `PKG_ORDERS`, `PKG_REPORTS` | Streams result sets and metadata to Node |
| `BULK COLLECT` + `FORALL` | `PKG_REPORTS.SALES_SUMMARY_SP` | Set-based refresh of `BB_PROD_SALES` |
| Cursor attributes (`%ROWCOUNT`, `%FOUND`) | `PKG_CATALOG.PROD_UPDATE_DESC_SP`, `PKG_BASKET.BASKET_UPDATE_QTY_SP`, `BASKET_REMOVE_SP` | Raises clear error when no row matched |

---

## Verification

Run the automated end-to-end Oracle + Express verification suite (tests all 9 required assignment inputs, triggers, wrappers, dynamic SQL injection rejection, dynamic report extensibility, and 2-session concurrent checkout):

```bash
npm run verify
```

Build the React production bundle:

```bash
npm run client:build
```
