---
name: x402 Pay-Per-Create
overview: "Use the x402 payment protocol from the start so each instance create is a small on-chain payment with no redirect: Control Plane returns 402 with payment requirements when payment is missing; frontend signs with Dynamic wallet and resends; server verifies and then creates the instance."
todos: []
isProject: false
---

# x402 Pay-Per-Create from the Start

Yes, you can use x402 from the start for pay-per-create. Each `POST /api/instances/create` becomes a gated call: no valid payment proof → server returns **402 Payment Required** with payment instructions; client (Dynamic wallet) signs, resends with payment header; server verifies (optionally via a facilitator), then creates the instance and records the payment. No redirects, no checkout page.

---

## 1. Flow (High Level)

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant CP as Control Plane
  participant Fac as Facilitator optional

  FE->>CP: POST /api/instances/create (auth, body)
  alt No payment proof
    CP->>FE: 402 + payment requirements (amount, destination, etc.)
    FE->>FE: Dynamic wallet signs payment
    FE->>CP: POST again with PAYMENT-SIGNATURE (or X-Payment)
    CP->>Fac: Verify payment (or verify locally)
    Fac-->>CP: Settlement confirmed
  end
  CP->>CP: Create instance, record in payments table
  CP->>FE: 200 + instance response
```



- **First request without payment:** Control Plane validates auth and body, then returns **402** with headers/body describing amount, currency, recipient, and any facilitator endpoint so the client can construct the payment.
- **Client:** On 402, frontend uses Dynamic’s wallet to sign the payment (and optionally submit to facilitator), then retries the same request with the payment proof in the header (e.g. **PAYMENT-SIGNATURE** per [x402](https://x402.gitbook.io/x402/core-concepts/http-402)).
- **Second request with payment:** Control Plane verifies the payment (via facilitator API or local verification), inserts a row into `payments`, then runs the existing create logic (Spawn Agent, DB inserts) and returns 200.

---

## 2. Control Plane Changes

**File:** [control-plane/index.js](control-plane/index.js) (or split into a small x402 middleware module).

- **Create handler logic:**
  - If request has valid payment proof (e.g. `PAYMENT-SIGNATURE` or `X-Payment`): verify with facilitator (or local rules), then **continue** to existing create logic (user lookup, spawn agent, insert instance and channels). Before responding 200, insert into `payments` (e.g. `user_id`, amount, currency, status `completed`, `external_id` = tx or facilitator reference).
  - If request has **no** valid payment proof: after validating auth and body (and blocked-user check), respond with **402** and a body/headers that describe:
    - Amount and currency (e.g. fixed “per create” amount in USDC).
    - Recipient (your treasury wallet or facilitator payout).
    - Facilitator URL / payment spec if the client is to submit through a facilitator (e.g. [Coinbase CDP](https://docs.cdp.coinbase.com/x402/core-concepts/how-it-works)).
- **Config:** Add env vars for per-create price (e.g. `X402_CREATE_AMOUNT`, `X402_CURRENCY`), facilitator API key/URL if using one, and recipient address. Use these when building the 402 response and when verifying.

**Dependencies:** Add whatever the x402 implementation guide and your chosen facilitator recommend (e.g. facilitator SDK or a small HTTP client to call the facilitator’s verify endpoint). No change to Spawn Agent or Docker flow.

---

## 3. Frontend Changes

**Files:** [frontend/lib/api.ts](frontend/lib/api.ts), [frontend/app/dashboard/create/page.tsx](frontend/app/dashboard/create/page.tsx) (or a small x402 client helper).

- **createInstance flow:**
  - Call `POST /api/instances/create` as today (auth + body).
  - If response is **402:** parse payment requirements from the response (body or headers). Use Dynamic’s connected wallet to sign the payment (and, if required, submit to facilitator). Retry the same `POST /api/instances/create` with the same body plus the payment proof header (e.g. `PAYMENT-SIGNATURE`).
  - If 200: show success and navigate as today. If 402 retry fails or verification fails, show an error (e.g. “Payment failed”).
- **Dynamic:** You already plan to use Dynamic for Web3 login (Ethereum + Solana). The same wallet can sign the x402 payment; follow [Dynamic’s x402 implementation guide](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/implementation) for the exact client flow and header names.

---

## 4. Payments Table and Identity

- **payments:** Keep the Supabase `payments` table as in the plan. For each successful create, insert a row: `user_id`, amount, currency, status `completed`, `external_id` (facilitator tx id or on-chain tx), optional `package_type` or `metadata` (e.g. `instance_create`). This gives you a clear record of every pay-per-create.
- **User identity:** Resolve user from the existing auth (Bearer wallet or user id). No need to tie payment to a “subscription” for the minimal version; pay-per-create is enough. You can later add `users.has_paid` or package flags if you introduce tiers.

---

## 5. Facilitator and Chain

- **Facilitator:** Using a facilitator (e.g. [Coinbase Developer Platform](https://docs.cdp.coinbase.com/x402/core-concepts/facilitator)) lets the server delegate verification and settlement (e.g. USDC on Base, low/zero fee). Alternatively you can verify payment yourself if you have a simpler on-chain flow.
- **Chain/currency:** Typically USDC on Base or another L2 for low fees. Configure amount and currency in Control Plane env (e.g. “0.10 USDC per create”). The 402 response must state exactly what the client should pay so the frontend can build the correct transaction.

---

## 6. Implementation Order (Within Your Larger Plan)

1. **Supabase + Control Plane fixes** (existing plan): DB with `payments` table; fix Control Plane bugs and add blocked-user check.
2. **x402 server side:** In Control Plane, add 402 response for `POST /api/instances/create` when payment is missing, and payment verification + `payments` insert when payment header is present. Wire env (amount, currency, facilitator, recipient).
3. **Dynamic Web3 login** (existing plan): So the frontend has a connected wallet (Ethereum or Solana).
4. **x402 client side:** In frontend, handle 402 in `createInstance`: parse requirements, sign with Dynamic, retry with payment header. Use [Dynamic x402 implementation](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/implementation) for exact APIs and headers.
5. **Frontend redesign** (existing plan): Can stay as-is; only the create flow gains the 402 → sign → retry step.

---

## 7. References

- [x402 core concepts (HTTP 402)](https://x402.gitbook.io/x402/core-concepts/http-402)
- [Dynamic x402 overview](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/overview)
- [Dynamic x402 implementation guide](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/implementation)
- [Coinbase CDP – How x402 works](https://docs.cdp.coinbase.com/x402/core-concepts/how-it-works)

Summary: **Yes, you can do pay-per-create with x402 from the start:** Control Plane returns 402 when payment is missing, frontend signs with Dynamic and resends, server verifies and then creates the instance and records the payment—all without redirects.