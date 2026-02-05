---
name: SpawnClaw Docs vs Code
overview: "Summary of all project .md files, codebase structure, code vs plan comparison, plus expanded scope: Supabase (Postgres) for users/instances/payments and account blocking, and a sleek crypto-native frontend redesign."
todos:
  - id: supabase-schema
    content: Define Supabase/Postgres schema (users with blocked_at, instances, instances_channels, payments) and migrations
    status: completed
  - id: control-plane-supabase
    content: Migrate Control Plane from SQLite to Supabase client; add blocked-user checks; fix existing bugs (app, async)
    status: completed
  - id: block-users
    content: Implement block-user flow (admin or API); reject requests for blocked users in Control Plane
    status: completed
  - id: payments-table
    content: Add payments table and wire to Control Plane (record payments, link to users/packages)
    status: completed
  - id: frontend-redesign
    content: Redesign frontend for crypto users (sleek, distinctive typography, dark glass/gradients, wallet prominence)
    status: completed
  - id: dynamic-web3-login
    content: Implement Dynamic.xyz Web3 login (Ethereum + Solana); replace WalletProvider with DynamicContextProvider
    status: completed
isProject: false
---

# SpawnClaw: Documentation Review and Code vs Plan Analysis

## 1. Project Markdown Files Summary


| File                                                                 | Purpose                                                                                                                                                                      |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [PHASE-1-COMPLETE.md](PHASE-1-COMPLETE.md)                           | Phase 1 completion report: Docker runtime, Spawn Agent API, quick start, architecture, known issues, Phase 2 next steps                                                      |
| [control-plane/README.md](control-plane/README.md)                   | Control Plane API: setup, endpoints (create/list/get/stop/status instances, health), DB schema (users, instances, instances_channels), auth (Bearer = userId), Phase 4 notes |
| [spawn-agent/README.md](spawn-agent/README.md)                       | Spawn Agent API: setup, POST /spawn, POST /stop, GET /status/:id, GET /health, security                                                                                      |
| [docker-runtime/README.md](docker-runtime/README.md)                 | Docker image: bootstraps OpenClaw, build/usage, env (TG_BOT_TOKEN)                                                                                                           |
| [docker-runtime/1-CLICK-DEPLOY.md](docker-runtime/1-CLICK-DEPLOY.md) | 1-click deploy guide: AI providers, gateway/channel config, API deploy example                                                                                               |
| [frontend/README.md](frontend/README.md)                             | Next.js frontend: wallet auth, instance management, dashboard, create wizard, API client, Phase 4 limitations                                                                |


No root-level roadmap (e.g. spawnclaw.md) was found; docs reference it.

---

## 2. Documented Architecture and Flow

```mermaid
flowchart LR
  subgraph control [Control Plane VPS A]
    NextJS[Next.js Frontend]
    CPAPI[Control Plane API]
  end
  subgraph compute [Compute VPS B]
    SpawnAPI[Spawn Agent API]
    Docker[Docker Control]
  end
  subgraph runtime [Per Instance]
    OpenClaw[OpenClaw CLI]
    Gateway[Gateway 18789]
  end
  NextJS --> CPAPI
  CPAPI --> SpawnAPI
  SpawnAPI --> Docker
  Docker --> runtime
```



- **Phase 1 (done):** Docker runtime image, Spawn Agent (Express, Docker), env-based config, Bearer auth.
- **Phase 2 (next):** Control Plane Backend API, instance DB, status polling, user auth, wallet connection.
- **Phase 4 (later):** Wallet signature verification, payments, usage/billing, rate limiting.

---

## 3. Code vs Documentation Comparison

### 3.1 What Matches the Plan

- **docker-runtime:** Dockerfile (Node 22, Debian), setup.sh (npm global openclaw, git HTTPS, omit optional), entrypoint.sh (onboard non-interactive, gateway, Telegram/WhatsApp env) align with [PHASE-1-COMPLETE.md](PHASE-1-COMPLETE.md) and [1-CLICK-DEPLOY.md](docker-runtime/1-CLICK-DEPLOY.md).
- **spawn-agent:** Express server, POST /spawn (env vars, docker run), POST /stop, GET /status/:id, GET /health, SPAWNCLAW_SECRET Bearer auth match [spawn-agent/README.md](spawn-agent/README.md). Spawn Agent returns `containerId` from `stdout.trim()` (container ID); docs say "containerId" — consistent.
- **control-plane (intent):** Endpoints and request/response shapes in code match [control-plane/README.md](control-plane/README.md): POST /api/instances/create, GET /api/instances, GET /api/instances/:id, POST /api/instances/:id/stop, POST /api/instances/:id/status, GET /health. DB tables (users, instances, instances_channels) and indexes match README schema.
- **frontend:** [frontend/README.md](frontend/README.md) matches app structure (dashboard, create wizard, instances/[id]), WalletProvider, api.ts (getInstances, getInstance, createInstance, stopInstance, getInstanceStatus). Auth uses wallet address as Bearer token.

### 3.2 Critical Bugs in Code (Blocking Correct Behavior)

**control-plane [index.js](control-plane/index.js):**

1. **Missing Express app and invalid DB usage**
  - `app` is never defined; all `app.use`, `app.post`, `app.get`, `app.listen` will throw ReferenceError.
  - `open(dbPath)` is used but `open` is not imported (only `sqlite3` is). The `sqlite3` npm package does not export `open`; it uses `new sqlite3.Database(path)`. So the server will fail at startup.
2. **Async/await misuse**
  - `query()` returns a Promise. These are used without `await`, so handlers get Promises instead of rows:
    - Line 94–96: `const users = query(...)` then `users[0]` — `users` is a Promise; `user` is undefined; later `user.api_key` will throw.
    - Line 100–101: `const instances = query(...)` then `instances[0]` — same.
    - Line 215–219: `const instance = query(...)` then spread `instance` and use `instance.selected_models` — same.
    - Line 221–225: `const channelConfig = query(...)` — same.
    - Line 250–256: `const instance = query(...)` then `instance.status`, etc. — same.
    - Line 289–295: same for status handler.
3. **Wrong DB API for single row**
  - Single-row reads should use `get()` and must be awaited (e.g. `const instance = await get(...)`), not `query()`.
4. **Health endpoint**
  - Line 325: `query('SELECT COUNT(*) ...').get()` — `query()` returns a Promise (no `.get()`). Should use `await get(...)` or `await query(...)` and use the first row.
5. **Schema vs code**
  - README schema for `users` has no `api_key`; code uses `user.api_key` for spawn. Either add `api_key` (or equivalent) to schema/docs or source API key elsewhere.

**control-plane [init-db.js](control-plane/init-db.js):**

- Uses `import { open } from 'sqlite3'`. The `sqlite3` package does not provide a named export `open`. So init-db will fail at runtime unless the project actually uses a different driver (e.g. `sqlite`) that exports `open`. Package.json has `"sqlite3": "^5.1.7"`, so this is a bug as written.

**Summary:** Control Plane will not start or will crash on first request due to missing `app`, invalid `open()`, missing awaits, and wrong use of `query`/`get`. Init-db may fail to run due to `open` import.

### 3.3 Minor Inconsistencies

- **Control Plane create response:** Code returns `createdAt`; README shows `createdAt` in one place and typo `createdAt: "2024-02-05T12:00:00.000Z"` — minor.
- **Frontend API vs backend:** Frontend expects `createdAt` / `updatedAt` (camelCase); backend DB columns are `created_at` / `updated_at`. If Control Plane returns snake_case in JSON, frontend types may not match unless backend or client normalizes.
- **Spawn Agent:** Returns `containerId: stdout.trim()` from `docker run -d`; Docker outputs container ID to stdout — correct. No discrepancy.

### 3.4 Phase 2 vs Current Code

- Phase 2 goals (Control Plane Backend API, instance DB, status polling, user auth, wallet connection) are **partially implemented**: Control Plane has routes and schema, frontend has wallet-based auth and polling. Implementation is **blocked by the bugs above** (app, db, async, health).

---

## 4. Recommended Fix Order (When Implementing)

**Note:** If migrating to Supabase (Section 7), follow **Section 9** instead; the steps below apply only if keeping SQLite.

1. **Control Plane**
  - Define Express app: `const app = express();`.
  - Replace `open(dbPath)` with the actual sqlite3 API (e.g. `new sqlite3.Database(dbPath)` with promisified helpers, or switch to `sqlite` and use its `open()`).
  - Add `await` to every `query()` and `get()` call in route handlers.
  - Use `get()` (and await it) for single-row reads (instance by id, user by id, health count).
  - Fix health handler to use awaited `get()` or `query()` and return the count.
  - Align `users` with usage: add `api_key` (or document where API key comes from) and update README schema if needed.
2. **init-db**
  - Use the same DB API as index.js (e.g. `new sqlite3.Database(dbPath)` and run CREATEs in a serialized way), or add and use the `sqlite` package and keep `open()`.
3. **Frontend**
  - Confirm Control Plane responses use camelCase for `createdAt`/`updatedAt` (or map in client) so [lib/api.ts](frontend/lib/api.ts) and types stay correct.

---

## 5. Diagram: Doc vs Code Status

```mermaid
flowchart TB
  subgraph docs [Documented]
    D1[Phase 1 Complete]
    D2[Phase 2 Next]
    D4[Phase 4 Later]
  end
  subgraph code [Current Code]
    C_runtime[Docker runtime]
    C_agent[Spawn Agent]
    C_cp[Control Plane]
    C_fe[Frontend]
  end
  D1 --> C_runtime
  D1 --> C_agent
  D2 --> C_cp
  D2 --> C_fe
  C_runtime -->|matches| D1
  C_agent -->|matches| D1
  C_cp -->|blocked by bugs| D2
  C_fe -->|matches docs| D2
```



---

## 6. Files to Change (When You Implement)


| Area            | File                                                 | Changes                                                                                                 |
| --------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Control Plane   | [control-plane/index.js](control-plane/index.js)     | Add `const app = express();`, fix DB open and all DB calls (await, use get for single row), fix /health |
| Control Plane   | [control-plane/init-db.js](control-plane/init-db.js) | Fix DB open (sqlite3.Database or sqlite package) — or remove once Supabase is in place                  |
| Docs (optional) | [control-plane/README.md](control-plane/README.md)   | Add `api_key` to users schema if keeping user-stored API key                                            |


No other .md files under the repo root (outside node_modules) were found; PHASE-1-COMPLETE.md is the main planning artifact. Frontend and docker-runtime READMEs are consistent with the code; Spawn Agent README matches implementation.

---

## 7. Supabase (PostgreSQL) Database

**Goal:** Replace SQLite with Supabase (Postgres) for all persistent data: users, instances, channels, payments, and support for blocking user accounts.

### 7.1 Why Supabase

- Managed Postgres with migrations, backups, and dashboard.
- Optional: Supabase Auth later for wallet/siwe integration.
- Row Level Security (RLS) can restrict access by user; service role for Control Plane server.
- Single source of truth for production; no local SQLite file.

### 7.2 Schema (Postgres / Supabase)

**users**

- `id` (uuid, PK, default gen_random_uuid())
- `wallet_address` (text, UNIQUE NOT NULL) — primary identifier for auth
- `api_key` (text, nullable) — stored AI provider key for spawn (optional; could be per-instance)
- `package_type` (text, default 'starter')
- `has_paid` (integer/bool, default 0/false)
- `blocked_at` (timestamptz, nullable) — when non-null, account is blocked; reject create/list/use
- `blocked_reason` (text, nullable) — optional admin note
- `created_at`, `updated_at` (timestamptz)

**instances**

- `id` (uuid, PK)
- `user_id` (uuid, FK → users.id)
- `activator`, `channel`, `channel_config` (jsonb or text), `selected_models` (jsonb)
- `gateway_endpoint`, `container_id`, `status`, `memory`, `cpus`
- `created_at`, `updated_at`

**instances_channels**

- `id` (uuid, PK)
- `instance_id` (uuid, FK → instances.id ON DELETE CASCADE)
- `channel_type`, `token`, `allowlist`

**payments**

- `id` (uuid, PK)
- `user_id` (uuid, FK → users.id)
- `amount` (numeric), `currency` (text, e.g. 'USD')
- `status` (text: pending, completed, failed, refunded)
- `external_id` (text) — Stripe payment intent ID or on-chain tx hash
- `package_type` (text) — which plan was purchased
- `created_at` (timestamptz)

Indexes: `users(wallet_address)`, `instances(user_id)`, `instances(status)`, `payments(user_id)`, `payments(external_id)`.

### 7.3 Payment Options: x402 Protocol (Usage-Based / Per-API)

The [x402 payment protocol](https://www.x402.org/) ([Dynamic x402 overview](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/overview)) uses HTTP **402 Payment Required**: the client pays as part of the same request (no redirects, no checkout page). It fits **usage-based** and **per-API** charging.

**Is it useful for SpawnClaw?** Yes, as a complement or alternative to a flat $10 package:


| SpawnClaw need                          | x402 fit                                                                                                                                                                                                                            |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Charge per instance create              | Server returns 402 with payment instructions; client signs payment (Dynamic wallet), resends with `X-Payment` header; server verifies and then creates instance.                                                                    |
| Charge per API call (e.g. status, stop) | Same pattern: gate premium or metered endpoints with 402.                                                                                                                                                                           |
| AI / agent billing later                | x402 is built for “charge per inference or API call” and autonomous agents.                                                                                                                                                         |
| No redirect, crypto-native              | Payments happen inside the HTTP flow; Dynamic handles signing; facilitators (e.g. [Coinbase Developer Platform](https://docs.cdp.coinbase.com/x402/core-concepts/facilitator)) handle settlement (e.g. USDC on Base, low/zero fee). |


**Recommendation:** Keep the `payments` table for recording all payments (including x402-settled ones via `external_id` = tx or facilitator reference). For Phase 4, either:

- **Option A:** Start with traditional one-time/subscription ($10 package) and add x402 later for per-create or per-API pricing, or  
- **Option B:** Use x402 from the start for pay-per-create (e.g. charge a fixed amount per `POST /api/instances/create`); frontend already uses Dynamic, so signing 402 payments fits the same wallet flow.

**References:** [Dynamic x402 overview](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/overview), [x402 implementation guide with Dynamic](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/implementation).

### 7.4 Blocking Users

- **Storage:** `users.blocked_at` (and optional `blocked_reason`). When `blocked_at IS NOT NULL`, treat account as blocked.
- **Control Plane:** On every authenticated request (create instance, list instances, get/stop/status), resolve user by Bearer (wallet or user id). If `user.blocked_at` is set, return `403 Forbidden` with a clear message (e.g. "Account is blocked").
- **Admin:** Either an admin API (e.g. `PATCH /api/admin/users/:id/block`) protected by admin key or Supabase dashboard / SQL to set `blocked_at`. Unblock by setting `blocked_at = NULL`.

### 7.5 Control Plane Changes for Supabase

- **Env:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server-only; never expose to frontend).
- **Deps:** Add `@supabase/supabase-js`. Remove `sqlite3` (and init-db or replace with Supabase migration runner).
- **Code:** Replace all SQLite `query`/`get`/`run` with Supabase client calls (`from('users').select().eq(...)`, `from('instances').insert()`, etc.). Fix existing bugs (define `app`, use async/await correctly) in the same pass.
- **Migrations:** Prefer Supabase migrations (SQL files in `supabase/migrations/`) for schema; run via Supabase CLI or dashboard.

### 7.6 Data Flow (High Level)

```mermaid
flowchart LR
  NextJS[Next.js] --> CPAPI[Control Plane API]
  CPAPI --> CheckBlock{User blocked?}
  CheckBlock -->|Yes| 403[403 Forbidden]
  CheckBlock -->|No| Supabase[(Supabase Postgres)]
  Supabase --> users[users]
  Supabase --> instances[instances]
  Supabase --> payments[payments]
```



---

## 8. Dynamic.xyz Web3 Login (Ethereum + Solana)

**Goal:** Use [Dynamic](https://www.dynamic.xyz/docs/overview/introduction/welcome) for Web3 login in the frontend, supporting **Ethereum-based networks** and **Solana** so users can sign in with either ecosystem.

### 8.1 Why Dynamic.xyz

- **Multi-chain:** Covers Ethereum (and EVM L2s) and Solana in one SDK ([Dynamic overview](https://www.dynamic.xyz/docs/overview/introduction/welcome)).
- **Unified auth:** One integration for wallet connection, optional smart wallets and key management.
- **React SDK:** Drop-in provider and hooks; fits Next.js frontend.

### 8.2 Frontend Implementation

- **Setup:** Create an environment at [app.dynamic.xyz](https://app.dynamic.xyz/); get an **environment ID**.
- **Packages:** Add `@dynamic-labs/sdk-react-core`, and chain-specific connectors:
  - **Ethereum:** `@dynamic-labs/ethereum` (e.g. `EthereumWalletConnectors`) for MetaMask, WalletConnect, etc.
  - **Solana:** `@dynamic-labs/solana` (Solana wallet connectors) for Phantom, etc.
- **Provider:** Replace the current custom [WalletProvider](frontend/components/WalletProvider.tsx) (MetaMask-only via `window.ethereum`) with **DynamicContextProvider** in the root layout ([frontend/app/layout.tsx](frontend/app/layout.tsx)), passing `environmentId` and both `EthereumWalletConnectors` and Solana connectors in `walletConnectors` (or the combined multi-chain preset if documented).
- **Auth usage:** Use Dynamic’s React hooks (e.g. primary wallet, connected state) to derive the **wallet address** for the Control Plane API. Keep sending this address (or a stable user id from Dynamic) as the Bearer token in API calls so the backend can resolve the user (Supabase `users` by `wallet_address`).
- **UI:** Use Dynamic’s embedded connect button / modal, or keep a custom “Connect” that opens Dynamic’s modal. In the redesign (Section 9), make the connect CTA prominent and consistent with the new design.

### 8.3 Backend / Control Plane Alignment

- **User identity:** Control Plane (and Supabase `users` table) should identify users by **wallet address**. Support both Ethereum (0x…) and Solana (base58) addresses in `users.wallet_address`; ensure uniqueness and indexing.
- **Auth header:** Frontend continues to send `Authorization: Bearer <wallet_address_or_user_id>`. If Dynamic exposes a persistent user id, the backend can alternatively resolve user by that id once stored at first login.

### 8.4 Files to Touch


| Area                     | File                                                                             | Changes                                                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend                 | [frontend/package.json](frontend/package.json)                                   | Add `@dynamic-labs/sdk-react-core`, `@dynamic-labs/ethereum`, `@dynamic-labs/solana` (or as per [Dynamic React docs](https://www.dynamic.xyz/docs/react))                                                      |
| Frontend                 | [frontend/app/layout.tsx](frontend/app/layout.tsx)                               | Wrap app with `DynamicContextProvider`; pass `environmentId` (env var) and Ethereum + Solana wallet connectors                                                                                                 |
| Frontend                 | [frontend/components/WalletProvider.tsx](frontend/components/WalletProvider.tsx) | Remove or refactor: replace with Dynamic hooks; re-export a thin wrapper that provides `address`, `isConnected`, `connect`, `disconnect` from Dynamic’s context so existing `useWallet()` callers keep working |
| Frontend                 | [frontend/components/ConnectWallet.tsx](frontend/components/ConnectWallet.tsx)   | Use Dynamic’s connect button or trigger Dynamic modal                                                                                                                                                          |
| Frontend                 | [frontend/.env.example](frontend/.env.example)                                   | Add `NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID`                                                                                                                                                                       |
| Control Plane / Supabase | users table, auth middleware                                                     | Ensure `wallet_address` accepts both 0x and base58; resolve user by wallet from Bearer                                                                                                                         |


### 8.5 Reference

- [Dynamic – Welcome & docs index](https://www.dynamic.xyz/docs/overview/introduction/welcome)
- [Dynamic – React PWA recipe (DynamicContextProvider, EthereumWalletConnectors)](https://www.dynamic.xyz/docs/overview/recipes/frameworks/react-pwa)
- Dynamic dashboard: [app.dynamic.xyz](https://app.dynamic.xyz/) for environment ID and chain configuration

---

## 9. Frontend Redesign for Crypto Users

**Goal:** Make the frontend sleek and visually distinctive for a crypto-native audience, moving away from the current generic look (indigo/purple gradients, generic cards, emoji, predictable layout).

### 9.1 Current State

- **Stack:** Next.js 14, Tailwind; after Section 8, wallet via Dynamic.xyz (Ethereum + Solana) as Bearer.
- **Aesthetic:** [tailwind.config.js](frontend/tailwind.config.js) uses `primary: #6366f1`, `secondary: #8b5cf6`, `dark`/`darker` slate; [globals.css](frontend/globals.css) defines `.btn-primary`, `.btn-secondary`, `.card`, `.input`. Landing and dashboard use gradient hero, numbered steps, emoji in cards, and standard centered layout. Feels generic and not crypto-specific.

### 9.2 Design Direction (Sleek, Crypto-Native)

- **Tone:** Dark-first, high-contrast, confident. Avoid “AI slop” (purple gradients on white, Inter, clichéd cards). Aim for something a crypto user would recognize as intentional and premium.
- **Typography:** Pair a distinctive display font (headings, wallet/CTAs) with a clean body font. Avoid Inter/Roboto; consider something with character (e.g. JetBrains Mono for data, a strong sans for headings).
- **Color:** Deep dark base (near black) with a single sharp accent (e.g. electric blue, green, or amber) for CTAs and key states. Subtle glass/gradient panels instead of flat cards.
- **Wallet prominence:** Connect (Dynamic.xyz) should feel like the primary action—visible, clear state (connected address truncated, chain indicator if desired), not buried. Consider a small balance or network indicator later.
- **Motion:** Subtle, purposeful: staggered hero reveal, hover states on instance cards, smooth transitions. No scattered gimmicks.
- **Spatial composition:** Consider asymmetry, stronger grid, or a clear “dashboard” vs “marketing” split. Instance list could feel more like a data-dense table or card grid with clear hierarchy.

### 9.3 Files and Scope

- **Global:** [frontend/app/globals.css](frontend/app/globals.css) — new variables, remove or replace generic `.card`/`.btn-*` with a cohesive system; optional grain/noise, subtle backgrounds.
- **Theme:** [frontend/tailwind.config.js](frontend/tailwind.config.js) — new palette, font families, spacing/radius tokens.
- **Layout:** [frontend/app/layout.tsx](frontend/app/layout.tsx) — font application, background treatment.
- **Landing:** [frontend/app/page.tsx](frontend/app/page.tsx) — hero, features, “How it works” with new typography and layout; remove or replace emoji with icons or nothing.
- **Dashboard:** [frontend/app/dashboard/page.tsx](frontend/app/dashboard/page.tsx) — instance list/cards, empty state, loading; sleek status indicators and actions.
- **Create wizard:** [frontend/app/dashboard/create/page.tsx](frontend/app/dashboard/create/page.tsx) — step indicator, form fields, and CTA styled to match.
- **Instance detail:** [frontend/app/dashboard/instances/[id]/page.tsx](frontend/app/dashboard/instances/[id]/page.tsx) — same design language.
- **Components:** [frontend/components/Navbar.tsx](frontend/components/Navbar.tsx), [frontend/components/ConnectWallet.tsx](frontend/components/ConnectWallet.tsx) — Dynamic connect CTA prominent; Navbar minimal and clear.
- **Reference:** Use the frontend-design skill for bold aesthetic choices, typography, and avoiding generic AI aesthetics while keeping the app functional and accessible.

### 9.4 Blocked-Account UX (Optional in Redesign)

- When API returns 403 with “Account blocked”, show a dedicated message (e.g. full-screen or banner) with support/contact. No need to change overall layout; just handle the error state clearly.

---

## 10. Updated Implementation Order

1. **Supabase:** Create project; add migrations for `users` (with `blocked_at`), `instances`, `instances_channels`, `payments`; run migrations.
2. **Control Plane:** Switch to Supabase client; fix Express app and async/await bugs; add blocked-user check on all authenticated routes; normalize JSON to camelCase for frontend where needed.
3. **Block users:** Implement admin or internal API to set `blocked_at`; document in README.
4. **Payments:** Wire payment recording (e.g. webhook or API) to insert/update `payments` and optionally `users.has_paid` / `users.package_type`.
5. **Dynamic.xyz Web3 login:** Add Dynamic SDK; replace WalletProvider with DynamicContextProvider (Ethereum + Solana); ensure Control Plane accepts both 0x and base58 wallet addresses.
6. **Frontend redesign:** Apply new design system (Tailwind, globals, fonts, colors); update landing, dashboard, create wizard, instance detail, Navbar, Dynamic connect CTA; optional blocked-account message.

