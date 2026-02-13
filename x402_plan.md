# x402 Implementation Plan for SpawnClaw

**Version:** 1.0  
**Date:** 2026-02-13  
**Status:** Planned

---

## Executive Summary

This document outlines the complete implementation plan for integrating x402 payment standard into SpawnClaw, replacing the existing custom SPAWNCLAW token deposit system with USDC-based payments via the x402 protocol.

**Key Changes:**

- Payment token: SPAWNCLAW → USDC
- Payment flow: Manual deposit verification → Automated 402 + facilitator
- Verification: Manual tx hash lookup → Automated via facilitator
- Supported chains: Base (mainnet), Solana (optional)

---

## 1. Current State Analysis

### 1.1 Existing Payment System

| Component        | Current Implementation                                    |
| ---------------- | --------------------------------------------------------- |
| Token            | Custom SPAWNCLAW token                                    |
| Deposit Flow     | Manual: User deposits → Admin verifies → Balance credited |
| Credit System    | 1 credit = $0.01 USD                                      |
| Instance Cost    | Configurable via `INSTANCE_COST_USD`                      |
| Supported Chains | Base, Solana                                              |
| Database Tables  | `deposits`, `payments`, `credits`, `creditPackages`       |

### 1.2 Current API Endpoints

- `POST /api/deposits/verify` - Manual deposit verification
- `POST /api/credits/purchase` - Purchase credits (future)
- `POST /api/instances/create` - Create instance (uses balance/credits)

---

## 2. x402 Overview

### 2.1 What is x402?

x402 is an open payment standard that enables:

- HTTP 402 Payment Required status code for payment requests
- Programmatic payments without accounts or sessions
- Micropayments for API calls and services
- Machine-to-machine payments for AI agents

### 2.2 Payment Flow

```
1. Client → Server: Request resource
2. Server: Check payment proof
3. If no payment:
   Server → Client: 402 Payment Required + payment instructions
4. Client: Sign payment with wallet
5. Client → Server: Retry with PAYMENT-SIGNATURE header
6. Server → Facilitator: Verify payment
7. Facilitator → Server: Verification result
8. Server → Client: 200 OK + resource
```

---

## 3. Implementation Plan

### Phase 1: Backend (API) Changes

#### 1.1 Install Dependencies

```bash
cd apps/api
npm install @x402/express @x402/core @x402/evm
```

#### 1.2 Environment Variables

Add to `apps/api/.env`:

```env
# x402 Configuration
X402_ENABLED=true
X402_FACILITATOR_URL=https://x402.org/facilitator
X402_PAY_TO=0xYourTreasuryWalletAddress
X402_NETWORK=eip155:84532
X402_CREATE_PRICE=$0.10

# For production:
# X402_FACILITATOR_URL=https://api.cdp.coinbase.com/platform/v2/x402
# X402_NETWORK=eip155:8453
```

#### 1.3 Create x402 Middleware Module

**File:** `apps/api/x402.js`

```javascript
import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { registerExactEvmScheme } from "@x402/evm/exact/server";

let facilitatorClient = null;
let server = null;

export function initX402() {
  const facilitatorUrl =
    process.env.X402_FACILITATOR_URL || "https://x402.org/facilitator";
  const payTo = process.env.X402_PAY_TO;
  const network = process.env.X402_NETWORK || "eip155:84532";
  const createPrice = process.env.X402_CREATE_PRICE || "$0.10";

  facilitatorClient = new HTTPFacilitatorClient({ url: facilitatorUrl });
  server = new x402ResourceServer(facilitatorClient);
  registerExactEvmScheme(server);

  return {
    server,
    routes: {
      "POST /api/instances/create": {
        accepts: [
          {
            scheme: "exact",
            price: createPrice,
            network: network,
            payTo: payTo,
          },
        ],
        description: "Create a new AI agent instance",
        mimeType: "application/json",
      },
    },
  };
}

export function getX402Server() {
  return server;
}
```

#### 1.4 Update Express App

**File:** `apps/api/index.js`

```javascript
import express from "express";
import { paymentMiddleware } from "@x402/express";
import { initX402, getX402Server } from "./x402.js";

// Initialize x402
const { routes, server } = initX402();

// Apply x402 payment middleware
app.use(paymentMiddleware(routes, server));
```

#### 1.5 Handle Payment in Create Endpoint

The middleware handles 402 automatically. For recording payments:

```javascript
// After successful payment verification, record in payments table
app.post("/api/instances/create", async (req, res) => {
  // x402 middleware verifies payment before reaching here
  // If payment valid, create instance as normal

  // Record payment
  await insertPayment({
    user_id: user.id,
    amount: createPrice, // e.g., "$0.10" → 0.10 USDC
    currency: "USDC",
    status: "completed",
    external_id: req.headers["payment-response"] || null,
    package_type: "instance_create",
  });

  // Proceed with instance creation...
});
```

---

### Phase 2: Database Schema Changes

#### 2.1 New Columns for Payments Table

```sql
-- Add to payments table
ALTER TABLE payments ADD COLUMN IF NOT EXISTS x402_payment_id VARCHAR(255);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS facilitator VARCHAR(255);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS network VARCHAR(50);
```

#### 2.2 Optional: Keep Credits for Backwards Compatibility

The existing credits system can remain for:

- Existing user balances
- Monthly free credits
- Coupon-based credits

New payments will go through x402/USDC.

---

### Phase 3: Frontend Changes

#### 3.1 Handle 402 Responses

**File:** `frontend/lib/x402-client.ts` (new)

```typescript
interface PaymentRequirements {
  scheme: string;
  price: string;
  network: string;
  payTo: string;
  description?: string;
}

export async function handleX402Payment(
  response: Response,
  signPayment: (requirements: PaymentRequirements) => Promise<string>,
): Promise<Response> {
  if (response.status !== 402) {
    return response;
  }

  const requirements = await response.json();
  const paymentSignature = await signPayment(requirements);

  // Retry with payment header
  return fetch(response.url, {
    method: "POST",
    headers: {
      ...Object.fromEntries([...response.headers]),
      "PAYMENT-SIGNATURE": paymentSignature,
    },
    body: JSON.stringify(requirements),
  });
}
```

#### 3.2 Update Instance Creation

**File:** `frontend/lib/api.ts`

```typescript
export async function createInstance(data: CreateInstanceRequest) {
  const response = await api.post("/instances/create", data);

  if (response.status === 402) {
    // Handle x402 payment
    const payment = await dynamic.signPayment(await response.json());
    return api.post("/instances/create", data, {
      headers: { "PAYMENT-SIGNATURE": payment },
    });
  }

  return response;
}
```

#### 3.3 Dynamic Wallet Integration

Ensure Dynamic wallet is configured for x402 signing:

- Connect Ethereum wallet (Base)
- Support USDC transactions
- Sign payment payloads

---

### Phase 4: Testing

#### 4.1 Testnet Setup

| Component   | Testnet Value                  |
| ----------- | ------------------------------ |
| Facilitator | `https://x402.org/facilitator` |
| Network     | Base Sepolia (`eip155:84532`)  |
| USDC        | Test USDC on Base Sepolia      |

#### 4.2 Test Cases

1. **No Payment:** Request → 402 + payment requirements
2. **With Payment:** Request + signature → 200 + instance
3. **Invalid Payment:** Request + bad signature → 402 error
4. **Concurrent Requests:** Multiple creates with payments
5. **Refund Flow:** Verify payment recording

#### 4.3 Manual Testing Commands

```bash
# Test protected endpoint without payment
curl -X POST http://localhost:6702/api/instances/create \
  -H "Authorization: Bearer $WALLET_TOKEN" \
  -d '{"model":"claude"}'

# Expected: 402 with payment requirements
```

---

### Phase 5: Production Deployment

#### 5.1 Production Environment

| Component   | Production Value                                |
| ----------- | ----------------------------------------------- |
| Facilitator | `https://api.cdp.coinbase.com/platform/v2/x402` |
| Network     | Base Mainnet (`eip155:8453`)                    |
| USDC        | Real USDC                                       |

#### 5.2 Configuration Checklist

- [ ] Set `X402_ENABLED=true`
- [ ] Configure treasury wallet in `X402_PAY_TO`
- [ ] Update facilitator URL to production
- [ ] Switch network to Base mainnet
- [ ] Set appropriate pricing

---

## 4. Pricing Model

### 4.1 Recommended Pricing

| Action                       | Price (USDC) |
| ---------------------------- | ------------ |
| Instance Create              | $0.10        |
| Credit Package (100 credits) | $1.00        |

### 4.2 Price Configuration

```env
X402_CREATE_PRICE=$0.10
```

Prices are specified in USD and converted to USDC automatically by the facilitator.

---

## 5. Migration Strategy

### 5.1 User Migration

1. **Existing Users:** Keep existing credits/balance intact
2. **New Payments:** Route through x402/USDC
3. **Dual System:** Support both credits and x402 temporarily

### 5.2 Deprecating SPAWNCLAW Token

1. Stop accepting new SPAWNCLAW token deposits
2. Migrate to USDC-only payments
3. Update documentation and UI

---

## 6. File Changes Summary

### 6.1 New Files

| File                          | Purpose                            |
| ----------------------------- | ---------------------------------- |
| `apps/api/x402.js`            | x402 initialization and middleware |
| `frontend/lib/x402-client.ts` | Client-side x402 handling          |

### 6.2 Modified Files

| File                  | Changes              |
| --------------------- | -------------------- |
| `apps/api/index.js`   | Add x402 middleware  |
| `apps/api/.env`       | Add x402 env vars    |
| `frontend/lib/api.ts` | Handle 402 responses |
| Database schema       | Add x402 columns     |

---

## 7. Dependencies

### 7.1 Backend

```json
{
  "@x402/express": "^latest",
  "@x402/core": "^latest",
  "@x402/evm": "^latest"
}
```

### 7.2 Frontend

- Dynamic wallet SDK with x402 support
- Existing API client modifications only

---

## 8. Timeline Estimate

| Phase   | Tasks             | Estimated Time |
| ------- | ----------------- | -------------- |
| Phase 1 | Backend setup     | 2-3 hours      |
| Phase 2 | Database changes  | 1 hour         |
| Phase 3 | Frontend changes  | 2-3 hours      |
| Phase 4 | Testing           | 2 hours        |
| Phase 5 | Production deploy | 1 hour         |

**Total:** ~8-10 hours

---

## 9. Risks and Mitigations

| Risk                        | Impact              | Mitigation                          |
| --------------------------- | ------------------- | ----------------------------------- |
| Facilitator downtime        | Payments fail       | Have fallback or local verification |
| Frontend integration issues | Payment flow breaks | Thorough testing, fallback UI       |
| USDC price volatility       | Amount mismatch     | Use facilitator's conversion        |
| User adoption               | Low adoption        | Clear UI, migration support         |

---

## 10. Success Criteria

- [ ] x402 middleware returns 402 for unpaid requests
- [ ] Payment signature verification works
- [ ] Instances created after successful payment
- [ ] Payments recorded in database
- [ ] Frontend handles 402 and retries
- [ ] Testnet tests pass
- [ ] Production deployment successful

---

## Appendix: Reference Links

- [x402 Documentation](https://docs.x402.org/introduction)
- [Quickstart for Sellers](https://docs.x402.org/getting-started/quickstart-for-sellers)
- [Facilitator Concepts](https://docs.x402.org/core-concepts/facilitator)
- [Dynamic x402 Guide](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/overview)
- [Coinbase CDP](https://docs.cdp.coinbase.com/x402/core-concepts/how-it-works)
- [x402 Ecosystem](https://www.x402.org/ecosystem?category=facilitators)
