# AGENTS.md

Guidance for AI agents (opencode) working with this repository.

## Project Overview

**Finper** is a personal finance SPA for tracking expenses, incomes, accounts, and savings. It runs in the browser using vanilla JavaScript, HTML5, and CSS3 — no build step and no npm dependencies. Auth and cross-device sync go through Supabase (`auth.js`, `sync.js`).

## Running the Application

Serve the folder with a static server and sign in with a Supabase account:

```
npx serve
```

Data is written to browser localStorage first and replicated to Supabase in the background (`Sync`). The app shows the login view until `Auth.checkSession()` finds a session.

## Architecture

### Module Pattern

All modules follow the IIFE pattern and are loaded in order in `index.html`:

```javascript
const ModuleName = (() => {
  function private() { }
  return { publicMethod };
})();
```

### Core Modules (`/js/`)

| Module | Responsibility |
|---|---|
| `store.js` | Data layer — localStorage CRUD, filtering, aggregation, suggestions |
| `ui.js` | Utilities — toasts, modals (focus management, Escape, focus trap), menus, label linking, date/currency formatting |
| `auth.js` | Supabase email/password auth and the login/signup/reset views |
| `sync.js` | Hybrid sync — pushes writes to Supabase, pulls on start |
| `archivo.js` | Import / download / delete / billing-date modals |
| `recurrentes.js` | Recurring-expense templates modal; `Recurring.generateDue()` runs on app start |
| `app.js` | State orchestrator — routes to views, binds sidebar nav and toolbar |
| `dashboard.js` | Metrics + Chart.js charts (line and bar) |
| `table.js` | Table view and pivot cross-tabulation |
| `search.js` | Global keyword search across all record types (toolbar input + results table) |
| `editor.js` | Column and category management (multi-step wizard) |
| `importer.js` | CSV/XLSX import via SheetJS (drag-and-drop supported) |

### App State

Central state lives in `App.state`:

```javascript
{ dataType: 'expenses'|'incomes'|'accounts', viewMode: 'dashboard'|'table'|'pivot', month, year }
```

After any data mutation, call `App.refresh()` to re-render. `App.refresh()` also syncs the sidebar (`aria-current`), the view toggle, and the page title from `state` — never toggle `.active` on nav buttons by hand.

`dataType` also accepts `'resumen'` and `'presupuesto'`, which are dashboard-only (the view toggle is hidden).

### Data Model (localStorage)

**Keys**: `finper_expenses`, `finper_incomes`, `finper_accounts`, plus metadata keys for categories, types, payment methods, and column definitions.

**Recurring expenses (device-local, not synced)**: `finper_recurring` holds templates `{ id, comentario, categoria, gasto, tipo, medioPago, dia, activo, ultimoMes }`. `Store.generateRecurring()` creates one real expense per due month (the day has arrived, up to 12 months back) through `Store.add`, so the expenses sync but the templates do not. It skips a month if an identical expense (same date, comment, category, amount) already exists. `ultimoMes` (`mm-yy`) is the last month handled; use `Store.setRecurringActive()` to pause/resume so paused months are not backfilled.

**Card summary**: `Store.getCardSummary()` derives the next invoice, later installments and a 6-month payment schedule from card expenses' `mesPago` (card installments are one expense per month, not a master record). Returns `null` without a billing date.

**Settings (device-local, not synced)**: `finper_monthly_budget` and `finper_billing_date` (próxima facturación de la tarjeta, `dd-mm-yy`). `Store.calcCardMesPago(fecha, offset)` deriva el mes de pago de un gasto con tarjeta: facturación + 1 mes (+ `offset` cuotas).

**Expense record**: `{ fecha (dd-mm-yy), mesPago (mm-yy), categoria, gasto, comentario, tipo, medioPago, id, _created, _updated }`

**Income record**: `{ fecha (mm-yy), monto, fuente, id, _created, _updated }`

**Account record**: `{ fecha (dd-mm-yy), fechaPago (mm-yy), persona, descripcion, tipo, monto, cuotaActual, totalCuotas, id, _created, _updated }`

Cuando una cuenta se paga en cuotas, `Store.addInstallmentAccounts()` crea **un registro por mes** (monto dividido, `fechaPago` avanzando un mes, `cuotaActual`/`totalCuotas`). No existe un registro maestro: cada cuota se edita o elimina de forma independiente.

Currency values are stored as integers (e.g., `50000` = $50,000 CLP). Parse with `Store.parseCurrency()`, format with `UI.formatCLP()`.

### Dates

- Expenses/accounts use `DD-MM-YY` format
- Incomes use `MM-YY` format
- Parse/format with `UI.parseDateDMY()`, `UI.formatDateDMY()`, `UI.parseDateMY()`, `UI.formatDateMY()`

### External Dependencies (CDN only)

- **Chart.js v4.4.4** — used in `dashboard.js` for line/bar charts
- **SheetJS v0.18.5** — used in `importer.js` for CSV/XLSX parsing

## CSS Design System

All design tokens are CSS variables defined in `styles.css` (sections: tokens · base · layout · controls · data · forms · overlays · auth · responsive). Use tokens, never literal colors — dark mode only works if everything goes through them. The dark values live in two identical blocks (`:root[data-theme="dark"]` and the `prefers-color-scheme: dark` media query); change both together. `UI.toggleTheme()` flips light/dark and persists the choice in `finper_theme`; `UI.getTheme()` returns the effective theme.

- Surfaces/text: `--color-bg`, `--color-surface`, `--color-surface-2`, `--color-border`, `--color-text`, `--color-muted`
- Brand: `--color-primary` (+ `-hover`, `-soft`, `--color-on-primary`), `--color-accent`
- Semantic text: `--color-success`, `--color-danger`, `--color-warning` (AA-safe on surfaces). For bar/chart fills use `--fill-success|warning|danger`
- Charts: `--chart-income`, `--chart-expense`, `--chart-savings`, `--chart-grid` — `dashboard.js` reads them through its `T` object on every render
- Spacing: `--space-1` (0.25rem) … `--space-12` (3rem), `--gutter`
- Typography: `--text-xs` … `--text-3xl`, `--font-family` (IBM Plex Sans). Amounts and months use `font-variant-numeric: tabular-nums`
- Radius: `--radius-sm` … `--radius-full`; transitions: `--transition-fast`, `--transition-base`

Layout: `.app-shell` = `.sidebar` (nav; becomes an icon rail ≤1099px and a bottom tab bar ≤767px) + `.app-main` (`.topbar` with the page `h1`, then `.main-content` with `.toolbar`).

Key classes: `.btn`, `.menu` / `.menu-panel` / `.menu-item`, `.segmented`, `.nav-item`, `.modal`, `.modal-overlay.active`, `.toast`, `.form-group`, `.metric-card`, `.data-table` (`td.num` / `th.num` right-align amounts), `.manage-list`, `.hidden` (display: none), `.visually-hidden`.

Do not add inline `style="..."` in JS templates (only data-driven values such as a progress-bar `width`); add a class to `styles.css` instead.

## Key Conventions

- **DOM**: no framework — direct `innerHTML`, `querySelector`, `addEventListener`
- **Modals**: toggled with `.active` class on `.modal-overlay`
- **Views**: shown/hidden with `.hidden` class
- **Column types** in `DEFAULT_COLUMNS` (`store.js`) determine input rendering in `table.js`: `date-dmy`, `date-my`, `currency`, `text`, `select`. El tipo `cuota` es **derivado** (se compone con `Store.formatCuota()` y no tiene campo propio): se excluye de importación y se escribe como texto en la exportación
- **Chart instances** in `dashboard.js` (`lineChart`, `barChart`) must be destroyed before re-creating on re-render
- Confirm dialogs are async Promise-based (`UI.confirm()`)

## Installable app (PWA)

`manifest.webmanifest`, `sw.js` and `icons/` make the app installable and available offline. The service worker is network-first (the latest files always win; the cache is only a fallback) and never intercepts Supabase requests. **When you add or rename a file under `js/`, `styles.css` or `icons/`, add it to `APP_SHELL` in `sw.js`** — a missing file makes the service worker install fail. Bump `CACHE_NAME` only if you need to force-drop old caches.

## Adding to the App

**New column on an existing data type:**
1. Add to `DEFAULT_COLUMNS[dataType]` in `store.js`
2. Update form input routing in `Table.openEditRow()`
3. Update import mapping in `Importer.handleFile()` if needed

**New dashboard metric:**
1. Add calculation in the relevant `Dashboard.render*Dashboard()` function
2. Add `.metric-card` HTML with appropriate color modifier class

**New data type:**
1. Add key + defaults in `Store.KEYS` and `Store.init()`
2. Define columns in `DEFAULT_COLUMNS`
3. Add toggle to toolbar, branches in `App.refresh()`, `Dashboard.render()`, `TableView.render()`, and `Importer`

## Git Conventions

- Use conventional commits format (feat:, fix:, docs:, refactor:).
- Keep commit subject lines under 72 characters.
- Work directly on `main`: commit there and push `main`. Do not create feature or bugfix branches.
- Before pushing, run `git fetch` and check `main` against `origin/main`: the project is also edited from another computer, so pull or rebase first if `origin/main` has new commits. Never force-push.
- No automated test suite exists — do NOT run `npm test` or `pytest`; verify manually (see Testing).

## Testing

No automated tests. Verify changes manually in the browser. Inspect stored data via DevTools → Application → Local Storage.

## Available Skills (opencode)

| Task | Skill |
|------|-------|
| Building UI components/pages, styling | `frontend-design` |
| Postgres queries / schema design / Supabase optimizations | `supabase-postgres-best-practices` |
| Stress-testing a plan, "grill me" | `grill-me` |
| Compressed communication mode | `caveman` |
| Compact session for handoff | `handoff` |
| Creating new agent skills | `write-a-skill` |

## MCP

Supabase MCP is configured in `opencode.jsonc` (remote server). Keep it in sync if the project ref changes.
