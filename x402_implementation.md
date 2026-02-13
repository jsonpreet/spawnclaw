# x402 Implementation Documentation

**Date:** 2026-02-13  
**Status:** Complete  
**Version:** 1.0

---

## Overview

This document describes the complete implementation of the x402 payment protocol for SpawnClaw. x402 enables instant crypto payments (USDC) for instance creation and credit purchases without manual verification.

---

## Architecture

### Payment Flow

```
1. User → API: POST /api/instances/create (no payment)
2. API: Check for valid payment proof
3. If no payment:
   API → User: 402 Payment Required + payment instructions
4. User: Wallet signs payment
5. User → API: Retry with PAYMENT-SIGNATURE header
6. API → Facilitator: Verify payment
7. Facilitator → API: Verification result
8. API → User: 200 OK + instance created
```

---

## Files Created

### 1. `apps/api/x402.js` (NEW)

x402 middleware initialization module that handles:

- Facilitator client setup
- Route configuration for protected endpoints
- Payment scheme registration (EVM exact scheme)

**Key Features:**

- Supports Base Sepolia (testnet) and Base mainnet
- Configurable prices via environment variables
- Returns 402 with payment requirements when no payment provided

```javascript
// Routes protected:
// - POST /api/instances/create ($0.10 default)
// - POST /api/credits/purchase ($1.00 default)
```

---

### 2. `apps/web/lib/x402-client.ts` (NEW)

Frontend x402 payment handler that:

- Detects 402 responses
- Decodes payment requirements from headers
- Signs payment using Dynamic wallet
- Retries request with payment signature

---

### 3. `supabase/migrations/20250213000000_x402_payments.sql` (NEW)

Database migration adding x402 tracking columns to payments table:

- `x402_payment_id` - Payment ID from facilitator
- `facilitator` - Facilitator service used
- `network` - Blockchain network (CAIP-2 format)

---

### 4. `x402_plan.md` (NEW)

Initial implementation planning document with:

- Architecture decisions
- Phase-by-phase breakdown
- Timeline estimates

---

## Files Modified

### 1. `apps/api/index.js`

**Changes:**

a) **Added x402 imports** (line ~124):

```javascript
import { initX402, getX402Config } from "./x402.js";
import { paymentMiddleware } from "@x402/express";
```

b) **Added x402 initialization** (lines ~132-144):

```javascript
let x402Server = null;
let x402Routes = null;
if (process.env.X402_ENABLED === "true") {
  const x402 = initX402();
  x402Server = x402.server;
  x402Routes = x402.routes;
}
```

c) **Added x402 middleware** (lines ~228-236):

```javascript
if (x402Server && x402Routes) {
  app.use(paymentMiddleware(x402Routes, x402Server));
}
```

d) **Added x402 status endpoint** (lines ~353-371):

```javascript
app.get("/api/x402/status", (_req, res) => {
  const config = getX402Config();
  // Returns enabled status, prices, network, facilitator
});
```

e) **Enhanced billing endpoint** (line ~3837+):

- Added x402 columns to payment transactions
- Chain, txHash, x402PaymentId, facilitator

f) **Added x402 transactions endpoint** (lines ~3876-3899):

```javascript
app.get("/api/admin/x402/transactions", requireAdminWallet, ...)
```

---

### 2. `apps/api/schema.js`

**Changes:**

Added x402 columns to payments table (lines ~97-100):

```javascript
x402_payment_id: text("x402_payment_id"),
facilitator: text("facilitator"),
network: text("network"),
```

---

### 3. `apps/api/.env.local`

**Changes:**

Added x402 environment variables:

```env
X402_ENABLED=true
X402_FACILITATOR_URL=https://x402.org/facilitator
X402_PAY_TO=0xD72DF24a344a0e78158a4A953174Eba25d339D94
X402_NETWORK=eip155:84532
X402_CREATE_PRICE=$0.10
X402_CREDIT_PRICE=$1.00
```

---

### 4. `apps/api/drizzle.config.js`

No changes - used existing config to run migration via:

```bash
cd apps/api && node node_modules/drizzle-kit/bin.cjs push
```

---

### 5. `apps/web/lib/api.ts`

**Changes:**

a) **Added x402 client initialization** (lines ~1-30):

```javascript
let x402Client: any = null;

function getX402Client() {
  // Initialize x402 client for handling 402 responses
}
```

b) **Updated createInstance method** (lines ~152-180):

```javascript
async createInstance(data: CreateInstanceRequest) {
  let response = await fetch(...);

  if (response.status === 402) {
    const x402 = getX402Client();
    if (x402) {
      response = await x402.handlePaymentRequired(response);
    }
  }

  return this.handleResponse<CreateInstanceResponse>(response, ...);
}
```

---

### 6. `apps/admin/lib/admin-api.ts`

**Changes:**

Added x402 API methods (lines ~287-300):

```javascript
async getX402Status(): Promise<{...}> {
  return this.request('/api/x402/status');
}

async getX402Transactions(): Promise<any[]> {
  return this.request('/api/admin/x402/transactions');
}
```

---

### 7. `apps/admin/app/admin/settings/page.tsx`

**Changes:**

Added x402 settings group (lines ~59-93):

```typescript
{
  label: "x402 Payments (USDC)",
  description: "Enable x402 payment protocol...",
  fields: [
    { key: "X402_ENABLED", label: "Enable x402 Payments" },
    { key: "X402_PAY_TO", label: "Payment Treasury Address" },
    { key: "X402_FACILITATOR_URL", label: "Facilitator URL" },
    { key: "X402_NETWORK", label: "Network (CAIP-2)" },
    { key: "X402_CREATE_PRICE", label: "Instance Create Price" },
    { key: "X402_CREDIT_PRICE", label: "Credit Package Price" },
  ],
}
```

---

### 8. `apps/admin/app/admin/page.tsx`

**Changes:**

a) **Added X402Status interface** (lines ~23-33):

```typescript
interface X402Status {
  enabled: boolean;
  facilitator?: string;
  network?: string;
  prices?: { instanceCreate: string; creditPurchase: string };
  currency?: string;
  message?: string;
}
```

b) **Added x402 status to dashboard** (lines ~30-35, ~106-155):

```typescript
const [x402Status, setX402Status] = useState<X402Status | null>(null);

// Fetch on load
const [s, p, x402] = await Promise.all([... , adminApi.getX402Status()]);

// Display widget showing x402 status, prices, network
```

---

### 9. `apps/admin/app/admin/billing/page.tsx`

**Changes:**

Enhanced billing page to show x402 transaction details:

- Chain column shows network
- TxHash column shows blockchain transaction
- New x402-specific fields: x402PaymentId, facilitator

---

### 10. `spawnclaw-api.env`

**Changes:**

Added x402 environment variables for production deployment template.

---

## Environment Variables

| Variable               | Description                 | Default                        | Example                                         |
| ---------------------- | --------------------------- | ------------------------------ | ----------------------------------------------- |
| `X402_ENABLED`         | Enable/disable x402         | `false`                        | `true`                                          |
| `X402_PAY_TO`          | Treasury wallet address     | -                              | `0x...`                                         |
| `X402_FACILITATOR_URL` | Payment facilitator         | `https://x402.org/facilitator` | `https://api.cdp.coinbase.com/platform/v2/x402` |
| `X402_NETWORK`         | Blockchain network (CAIP-2) | `eip155:84532`                 | `eip155:8453`                                   |
| `X402_CREATE_PRICE`    | Price per instance          | `$0.10`                        | `$0.50`                                         |
| `X402_CREDIT_PRICE`    | Price per credit package    | `$1.00`                        | `$5.00`                                         |

### Network Identifiers (CAIP-2)

| Network                | CAIP-2 Identifier                         |
| ---------------------- | ----------------------------------------- |
| Base Mainnet           | `eip155:8453`                             |
| Base Sepolia (Testnet) | `eip155:84532`                            |
| Solana Mainnet         | `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` |
| Solana Devnet          | `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1` |

---

## API Endpoints

### Public Endpoints

| Endpoint           | Method | Description                                  |
| ------------------ | ------ | -------------------------------------------- |
| `/api/x402/status` | GET    | Returns x402 enabled status, prices, network |
| `/api/pricing`     | GET    | Returns pricing including x402 info          |

### Protected Endpoints (x402 Payment Required)

| Endpoint                | Method | Price                  |
| ----------------------- | ------ | ---------------------- |
| `/api/instances/create` | POST   | `$0.10` (configurable) |
| `/api/credits/purchase` | POST   | `$1.00` (configurable) |

### Admin Endpoints

| Endpoint                       | Method | Description            |
| ------------------------------ | ------ | ---------------------- |
| `/api/admin/x402/transactions` | GET    | List all x402 payments |

---

## Database Schema

### Payments Table (Enhanced)

```sql
ALTER TABLE payments ADD COLUMN x402_payment_id VARCHAR(255);
ALTER TABLE payments ADD COLUMN facilitator VARCHAR(255);
ALTER TABLE payments ADD COLUMN network VARCHAR(50);
```

---

## Testing

### Test 402 Response

```bash
curl -X POST http://localhost:3000/api/instances/create \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $WALLET" \
  -d '{"channel":"telegram","activator":"general"}'

# Expected: HTTP 402 Payment Required
# Header: PAYMENT-REQUIRED: <base64-encoded-payment-requirements>
```

### Decode Payment Requirements

```bash
echo "<PAYMENT-REQUIRED-header-value>" | base64 -d

# Returns:
# {
#   "x402Version": 2,
#   "error": "Payment required",
#   "accepts": [{
#     "scheme": "exact",
#     "network": "eip155:84532",
#     "amount": "100000",  // $0.10 in USDC (6 decimals)
#     "asset": "0x036CbD...", // USDC contract
#     "payTo": "0xD72DF..."
#   }]
# }
```

---

## Frontend Integration

### Payment Flow

1. User clicks "Create Instance"
2. API returns 402 (Payment Required)
3. Frontend decodes payment requirements
4. Dynamic wallet signs payment
5. Frontend retries with `PAYMENT-SIGNATURE` header
6. API verifies with facilitator
7. Instance created on success

---

## Migration from SPAWNCLAW Token

### Current State (Before)

- Custom SPAWNCLAW token deposits
- Manual deposit verification
- Credit-based system

### New State (With x402)

- USDC payments via x402
- Instant verification via facilitator
- Configurable pricing

### Migration Steps

1. Enable x402 in settings (set `X402_ENABLED=true`)
2. Configure treasury address (`X402_PAY_TO`)
3. Set prices (`X402_CREATE_PRICE`, `X402_CREDIT_PRICE`)
4. Existing credits remain functional
5. New payments go through x402

---

## Security Considerations

1. **Payment Verification:** Always verify payments via facilitator before granting access
2. **Treasury Security:** Keep treasury wallet secure with multi-sig recommended
3. **Network Validation:** Validate network matches expected CAIP-2 format
4. **Timeout Handling:** x402 payments have 300-second timeout

---

## Troubleshooting

### Common Issues

1. **402 not returned:**
   - Check `X402_ENABLED=true` in environment
   - Verify route matches exactly (`POST /api/instances/create`)

2. **Payment verification fails:**
   - Check facilitator URL is correct
   - Verify wallet has sufficient USDC balance
   - Ensure network matches (testnet vs mainnet)

3. **Middleware not applied:**
   - Check x402 initialization logs
   - Verify `x402Routes` is not null

---

## Dependencies

### Backend

```json
{
  "@x402/express": "^2.3.0",
  "@x402/core": "^latest",
  "@x402/evm": "^latest"
}
```

### Frontend

- Dynamic wallet SDK (existing)
- No additional dependencies required

---

## Future Enhancements

1. **Multi-network support:** Add Solana payments
2. **Subscription model:** Recurring payments
3. **Refund handling:** Process refunds for failed services
4. **Bazaar integration:** Service discovery
5. **Webhooks:** Notify on payment events

---

## References

- [x402 Documentation](https://docs.x402.org/introduction)
- [Quickstart for Sellers](https://docs.x402.org/getting-started/quickstart-for-sellers)
- [Dynamic x402 Guide](https://www.dynamic.xyz/docs/overview/recipes/integrations/x402/overview)
- [Coinbase CDP](https://docs.cdp.coinbase.com/x402/core-concepts/how-it-works)
