---
name: Custom token deposit launch
overview: "Launch tonight with custom token deposits: 10 treasury addresses (5 Base, 5 Solana), user buys token from Clanker/pump.fun/Bags and sends to treasury, backend verifies tx and credits balance; 1 package = 1 instance create gated by balance. x402 support deferred to a later phase."
todos: []
isProject: false
---

# Custom Token Deposit + 1 Package Instance (Launch Tonight)

## Goal

- **Tonight:** Website + instance creation with **1 package** only. Users **buy your token** (Clanker, pump.fun, Bags), **deposit** by sending token to one of **10 treasury addresses** (5 Base, 5 Solana). Backend **verifies** the tx on-chain and **credits balance**. Creating an instance **consumes 1 package** (deduct balance). No x402 for now.
- **Later phase:** Add x402 support (per-request payment) alongside or instead of balance.

---

## 1. Architecture

```mermaid
sequenceDiagram
  participant User
  participant Frontend
  participant ControlPlane
  participant Chain as Base/Solana RPC

  User->>Frontend: Connect wallet (Dynamic)
  User->>User: Buy token (Clanker/pump.fun/Bags)
  User->>Chain: Send token to treasury address
  User->>Frontend: Enter tx hash + chain
  Frontend->>ControlPlane: POST /api/deposits/verify { chain, txHash }
  ControlPlane->>Chain: Fetch tx, verify to/from/token/amount
  ControlPlane->>ControlPlane: Insert deposit, user.balance += amount
  ControlPlane->>Frontend: { balance, credited }
  User->>Frontend: Create instance
  Frontend->>ControlPlane: POST /api/instances/create (auth, body)
  ControlPlane->>ControlPlane: Check balance >= 1 package, deduct, spawn
  ControlPlane->>Frontend: 200 + instance
```

---

## 2. Treasury and config

- **10 addresses:** 5 Base (EVM), 5 Solana. You create these (e.g. new wallets) and put them in env; no code generates them.
- **Env (control-plane):**
  - `TREASURY_BASE` – comma-separated (e.g. `0x1,0x2,0x3,0x4,0x5`)
  - `TREASURY_SOLANA` – comma-separated (5 Solana addresses)
  - `TOKEN_ADDRESS_BASE` – ERC-20 contract (Base)
  - `TOKEN_ADDRESS_SOLANA` – SPL token mint (Solana)
  - `TOKEN_DECIMALS_BASE`, `TOKEN_DECIMALS_SOLANA` (e.g. 18, 6)
  - `PACKAGE_TOKEN_AMOUNT` – tokens per 1 package in **smallest units** (e.g. `1000000` = 1 token if 6 decimals)
  - `BASE_RPC_URL`, `SOLANA_RPC_URL` (optional; fallback to public RPC)
- **Backend:** Parse treasury lists once at startup; use in deposit verification (recipient must be one of the 5 for that chain).

---

## 3. Schema and DB

**New/updated:**

- **users:** Add `balance` (NUMERIC DEFAULT 0) – token balance in smallest units.
- **deposits:** New table: `id`, `user_id` (FK), `chain` (text: 'base'|'solana'), `tx_hash` (UNIQUE), `from_address`, `amount` (numeric), `created_at`. Prevents double-credit for same tx.

**Files:**

- [control-plane/schema.js](control-plane/schema.js) – add `balance` to users; add `deposits` table.
- New migration in [supabase/migrations/](supabase/migrations/) (e.g. `..._deposits_balance.sql`) for existing deployments: `ALTER TABLE users ADD COLUMN balance NUMERIC DEFAULT 0;` + `CREATE TABLE deposits (...);`

**DB layer ([control-plane/db.js](control-plane/db.js)):**

- `getUserBalance(userId)` – return current balance (and optionally package count).
- `insertDeposit(row)` – insert deposit; `incrementUserBalance(userId, amount)` – add to `users.balance`.
- `deductUserBalance(userId, amount)` – subtract (with check balance >= amount); used on instance create.

---

## 4. Deposit verification (Control Plane)

**POST /api/deposits/verify**

- **Auth:** Bearer = wallet address (same as today). Resolve or **create user** by wallet (so first-time depositors get a row).
- **Body:** `{ chain: 'base' | 'solana', txHash: string }`
- **Logic:**
  - If `tx_hash` already in `deposits` → return current balance and "already credited" (idempotent).
  - **Base:** Fetch tx via `eth_getTransactionByHash` + receipt; parse logs for ERC-20 `Transfer(to, from, value)`. Require: `to` in treasury list for Base, `from` = authenticated wallet, token = `TOKEN_ADDRESS_BASE`, `value` > 0. Credit `value` (raw) to user.
  - **Solana:** Fetch tx (getTransaction); parse for SPL Token transfer where destination is one of Solana treasuries, source = user, mint = `TOKEN_ADDRESS_SOLANA`, amount > 0. Credit that amount.
  - Insert `deposits` row; add amount to `users.balance`. Return `{ balance, credited, packages }` (packages = floor(balance / PACKAGE_TOKEN_AMOUNT)).

**RPC:** Use `BASE_RPC_URL` / `SOLANA_RPC_URL` or public endpoints. Base: standard `eth_*`; Solana: `getTransaction` (and decode SPL transfer). No new heavy deps if we use `fetch` to RPC; optional: light lib for decoding Solana tx (e.g. `@solana/web3.js` for parsing).

---

## 5. Instance create (tonight: balance only, no x402)

**POST /api/instances/create**

- **Change:** For this launch, **remove or bypass** the 402 flow. Do **not** require `X-Payment` / payment proof.
- **New gate:** Resolve user by wallet; ensure `user.balance >= PACKAGE_TOKEN_AMOUNT`. If not → **403** (or 402 with a simple message "Insufficient balance; deposit tokens" and a link – your choice; 403 is simpler).
- **On success:** Call `deductUserBalance(userId, PACKAGE_TOKEN_AMOUNT)`; then run **existing** create logic (Spawn Agent, insert instance and channels). Optionally insert a row in `payments` with `currency: 'TOKEN'`, `external_id: null`, for consistency.
- **Placeholder:** Add a short comment or env (e.g. `USE_X402=false`) so "add x402 support in next phase" is explicit.

**Files:** [control-plane/index.js](control-plane/index.js) – replace/bypass 402 branch with balance check + deduct; keep rest of create unchanged.

---

## 6. New API endpoints (Control Plane)

- **GET /api/balance** – Auth = wallet. Return `{ balance, packages }` (packages = floor(balance / PACKAGE_TOKEN_AMOUNT)).
- **GET /api/treasury** – Optional. Return `{ base: string[], solana: string[] }` so frontend can show "Send to one of these addresses" without baking addresses in client. If you prefer addresses only in env and not exposed, you can skip this and pass treasury list via frontend env.
- **POST /api/deposits/verify** – As above.

---

## 7. Frontend

- **Balance:** Show in navbar or dashboard (e.g. "X tokens (Y packages)").
- **Deposit flow:**
  - Copy/links: "Buy token" → Clanker, pump.fun, Bags (external links).
  - Show treasury addresses (from GET /api/treasury or env): "Send [TOKEN] to one of these addresses (Base)" and "(Solana)."
  - "I've deposited" → input **tx hash**, select **chain** (Base/Solana) → call **POST /api/deposits/verify** → show success and updated balance.
- **Create instance:** Before or when opening create wizard, **GET /api/balance**. If `packages < 1`, show "Deposit tokens to get at least 1 package" and link to deposit; disable or hide "Create instance" until balance is sufficient. On submit, call **POST /api/instances/create** (no 402 retry or X-Payment header for tonight).
- **API client ([frontend/lib/api.ts](frontend/lib/api.ts)):** Add `getBalance()`, `verifyDeposit(chain, txHash)`, optionally `getTreasury()`. Remove or don't use 402 retry path for create (keep code path for later if you want).

**Files:** [frontend/app/dashboard/page.tsx](frontend/app/dashboard/page.tsx) (balance), new page or section e.g. [frontend/app/dashboard/deposit/page.tsx](frontend/app/dashboard/deposit/page.tsx) (deposit form + treasury + verify), [frontend/app/dashboard/create/page.tsx](frontend/app/dashboard/create/page.tsx) (check balance, block create if < 1 package).

---

## 8. x402 later

- **Tonight:** No x402; no facilitator; no 402 response or PAYMENT-SIGNATURE. Only balance gate + deduct.
- **Next phase:** Re-introduce 402 for create (e.g. optional dual path: pay with balance **or** pay with x402 in same request). Plan and code comments should reference "add x402 support in next phase."

---

## 9. Implementation order

1. **Schema + migration:** Add `users.balance`, table `deposits`; update [control-plane/schema.js](control-plane/schema.js) and add SQL migration.
2. **DB helpers:** getBalance, insertDeposit, incrementUserBalance, deductUserBalance; ensure user create-on-first-use in deposit flow.
3. **Config:** Parse treasury and token env in control plane; add GET /api/treasury and GET /api/balance.
4. **Verify endpoint:** POST /api/deposits/verify with Base + Solana tx verification (RPC + log/tx parsing).
5. **Create gate:** Replace 402 flow with balance check + deduct in POST /api/instances/create.
6. **Frontend:** Balance display, deposit page (treasury + verify), create wizard gated by balance; API client updates.

---

## 10. Out of scope tonight

- x402 / facilitator / 402 response.
- Multiple packages or tiers (only "1 package = 1 create").
- Withdrawals or refunds (deposits are one-way for this launch).
