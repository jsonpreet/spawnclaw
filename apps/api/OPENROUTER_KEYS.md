# OpenRouter Provisioning Keys — Full Documentation

## What Are Provisioning Keys?

OpenRouter's **Provisioning API** lets you programmatically create, manage, and delete API sub-keys from a single master account. Each sub-key can have its own spending limit. This is how SpawnClaw tracks and enforces per-user AI credit usage without modifying Docker containers.

**Official docs:** https://openrouter.ai/docs/api/api-reference/api-keys/create-keys

---

## How It Works (Big Picture)

```
┌─────────────────────────────────────────────────────────────────────┐
│                        SpawnClaw Architecture                       │
│                                                                     │
│  1. SETUP (one-time)                                                │
│     You create a "Management Key" on OpenRouter dashboard           │
│     → https://openrouter.ai/settings/provisioning-keys              │
│     → Store it as OPENROUTER_PROVISIONING_KEY in admin settings     │
│                                                                     │
│  2. USER SPAWNS INSTANCE                                            │
│     Control Plane API (index.js)                                    │
│       → Calls POST /api/v1/keys with { name, limit: $5 }           │
│       → OpenRouter returns a NEW API key (sub-key)                  │
│       → Sub-key is stored in `openrouter_keys` DB table             │
│       → Sub-key is injected into Docker container as                │
│         OPENROUTER_API_KEY env var                                   │
│                                                                     │
│  3. USER CHATS WITH AI                                              │
│     User → OpenClaw Gateway → OpenRouter API (using sub-key)        │
│       → OpenRouter tracks token usage per sub-key                   │
│       → OpenRouter calculates cost: tokens × model price            │
│       → When limit ($5) is hit → returns HTTP 402                   │
│                                                                     │
│  4. BACKGROUND SYNC (every 60 seconds)                              │
│     usage-sync.js polls GET /api/v1/keys                            │
│       → Gets current usage (USD) for each sub-key                   │
│       → Calculates delta since last sync                            │
│       → Deducts credits from user's balance in DB                   │
│       → Logs transaction in credit_transactions table               │
│                                                                     │
│  5. USER BUYS MORE CREDITS                                          │
│     User purchases credit package (crypto → USD → credits)          │
│       → API calls PATCH /api/v1/keys/{hash} to increase limit      │
│       → Instance immediately has more capacity                      │
│       → If key was "exhausted", it becomes "active" again           │
│                                                                     │
│  6. INSTANCE STOPPED                                                │
│     API calls DELETE /api/v1/keys/{hash}                            │
│       → Sub-key is revoked on OpenRouter                            │
│       → Key marked as "revoked" in our DB                           │
└─────────────────────────────────────────────────────────────────────┘
```

---

## OpenRouter Provisioning API Reference

All requests use `Authorization: Bearer <MANAGEMENT_KEY>` header.

### Create a Key
```
POST https://openrouter.ai/api/v1/keys
Content-Type: application/json

{
  "name": "spawnclaw-<instanceId>",     // descriptive name
  "limit": 5.00,                         // spending limit in USD
  "limit_reset": null                    // null = no auto-reset (we manage resets)
}

Response (201):
{
  "key": "sk-or-v1-abc123...",          // the actual API key (shown ONCE)
  "data": {
    "hash": "abc123def456",              // unique identifier for this key
    "name": "spawnclaw-<instanceId>",
    "limit": 5.00,
    "limit_remaining": 5.00,
    "usage": 0,
    "disabled": false,
    "created_at": "2026-02-09T..."
  }
}
```

### List All Keys (with usage stats)
```
GET https://openrouter.ai/api/v1/keys

Response (200):
{
  "data": [
    {
      "hash": "abc123def456",
      "name": "spawnclaw-<instanceId>",
      "limit": 5.00,
      "limit_remaining": 3.25,
      "usage": 1.75,                     // total USD spent on this key
      "disabled": false
    },
    ...
  ]
}
```

### Update Key Limit (recharge)
```
PATCH https://openrouter.ai/api/v1/keys/<hash>
Content-Type: application/json

{
  "limit": 10.00                         // new spending limit in USD
}
```

### Delete/Revoke a Key
```
DELETE https://openrouter.ai/api/v1/keys/<hash>

Response (200): success
```

### Optional Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | Key name (required on create) |
| `limit` | number \| null | Spending limit in USD |
| `limit_reset` | string \| null | `"daily"`, `"weekly"`, `"monthly"`, or `null` |
| `expires_at` | string \| null | ISO 8601 UTC expiration timestamp |

---

## Credit Economics

**1 credit = $0.01 USD | $5/month = 500 credits**

### What 500 Credits ($5) Buys Per Model

| Model | OpenRouter ID | Input/1M tokens | Output/1M tokens | Avg cost/request* | Requests for $5 |
|-------|--------------|-----------------|------------------|-------------------|-----------------|
| Gemini 3 Flash | `google/gemini-3-flash-preview` | $0.50 | $3.00 | ~$0.0016 | ~3,125 |
| GPT-4o | `openai/gpt-4o` | $2.50 | $10.00 | ~$0.006 | ~833 |
| Claude Opus 4.5 | `anthropic/claude-opus-4.5` | $5.00 | $25.00 | ~$0.014 | ~357 |

*Assumes ~800 input tokens + ~400 output tokens per request (typical chat message)

### How Token Pricing Works

OpenRouter calculates costs using the same rates as the underlying provider:

```
cost = (input_tokens / 1,000,000) × input_price + (output_tokens / 1,000,000) × output_price

Example: GPT-4o request with 1000 input, 800 output tokens:
cost = (1000 / 1,000,000) × $2.50 + (800 / 1,000,000) × $10.00
     = $0.0025 + $0.008
     = $0.0105 USD
     = 1.05 credits (rounded up to 2 credits)
```

OpenRouter does this calculation automatically per request. We don't need to count tokens ourselves — we just read the aggregate `usage` (USD) from the key stats.

---

## Files Involved

### New Files (created by this feature)

| File | Purpose |
|------|---------|
| `apps/api/openrouter-keys.js` | Wraps OpenRouter Provisioning API. Functions: `createKey()`, `listKeys()`, `updateKeyLimit()`, `deleteKey()` |
| `apps/api/usage-sync.js` | Background job (60s interval). Polls OpenRouter for usage, deducts credits, logs transactions. Functions: `syncUsage()`, `startUsageSync()`, `stopUsageSync()` |
| `apps/api/OPENROUTER_KEYS.md` | This documentation file |

### Modified Files

| File | What Changed |
|------|-------------|
| `apps/api/schema.js` | Added `openrouter_keys` table (tracks sub-keys per instance) and `ai_usage_records` table (usage log) |
| `apps/api/db.js` | Added CRUD functions: `insertOpenRouterKey`, `getActiveOpenRouterKeys`, `getActiveKeysByUser`, `getOpenRouterKeyByInstance`, `updateOpenRouterKeyUsage`, `updateOpenRouterKeyStatus`, `updateOpenRouterKeyLimit`, `insertAiUsageRecord`, `getAiUsageByUser`, `getAiUsageSummaryByUser`, `getAiUsageByInstance`, `getPlatformUsageSummary`, `getAllOpenRouterKeys` |
| `apps/api/settings-cache.js` | Added defaults: `OPENROUTER_PROVISIONING_KEY`, `CREDIT_USD_RATIO` (100), `USAGE_SYNC_INTERVAL_MS` (60000), `LOW_CREDIT_THRESHOLD` (50). Changed `MONTHLY_FREE_CREDITS` from 5 → 500 |
| `apps/api/index.js` | Modified instance create (provisions sub-key), instance stop (revokes sub-key), credit purchase (updates key limit), monthly free credits (updates key limit). Added endpoints: `/api/usage`, `/api/usage/history`, `/api/credits/estimate`, `/api/admin/usage/summary`, `/api/admin/openrouter-keys`. Starts usage sync on bootstrap. |

### Unchanged Files (no modifications needed)

| File | Why |
|------|-----|
| `docker-runtime/entrypoint.sh` | Already reads `OPENROUTER_API_KEY` env var — we just inject a per-user key instead of the shared one |
| `docker-runtime/Dockerfile` | No container changes |
| `spawn-agent/index.js` | Already accepts `openrouterApiKey` param in spawn config |

---

## Database Tables

### `openrouter_keys` — Tracks provisioned sub-keys

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid | Primary key |
| `user_id` | uuid | FK → users.id |
| `instance_id` | uuid | FK → instances.id |
| `key_hash` | text (unique) | OpenRouter key hash (used for API calls) |
| `key_name` | text | Descriptive name (`spawnclaw-{instanceId}`) |
| `limit_usd` | numeric | Current spending limit in USD |
| `usage_usd` | numeric | Last synced usage in USD (from OpenRouter) |
| `last_synced_at` | timestamp | When usage was last polled |
| `status` | text | `active`, `exhausted`, or `revoked` |
| `created_at` | timestamp | When key was created |

### `ai_usage_records` — Usage log for dashboard

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid | Primary key |
| `user_id` | uuid | FK → users.id |
| `instance_id` | uuid | FK → instances.id |
| `openrouter_key_hash` | text | Links to the sub-key |
| `cost_usd` | numeric | Cost delta for this sync period |
| `credits_deducted` | numeric | Credits deducted (cost × 100) |
| `description` | text | Human-readable description |
| `created_at` | timestamp | When recorded |

---

## API Endpoints

### User Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/usage` | User's total AI usage summary (cost, credits used, request count) |
| `GET` | `/api/usage/history` | Paginated usage records. Query: `?limit=50` |
| `GET` | `/api/credits/estimate` | Shows what credits buy per model (requests per 500 credits) |
| `GET` | `/api/credits` | Get credit balance (also triggers monthly free credit allocation) |
| `POST` | `/api/credits/purchase` | Buy a credit package (deducts USD balance, adds credits, updates key limits) |

### Admin Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/admin/usage/summary` | Platform-wide usage totals |
| `GET` | `/api/admin/openrouter-keys` | List all provisioned sub-keys with status |

---

## Settings (Admin Panel)

| Key | Default | Description |
|-----|---------|-------------|
| `OPENROUTER_PROVISIONING_KEY` | `''` | Management key from OpenRouter (required to enable provisioning) |
| `CREDIT_USD_RATIO` | `100` | Credits per $1 USD (100 means 1 credit = $0.01) |
| `USAGE_SYNC_INTERVAL_MS` | `60000` | How often to poll OpenRouter for usage (ms) |
| `LOW_CREDIT_THRESHOLD` | `50` | Credits threshold for low-balance warnings |
| `MONTHLY_FREE_CREDITS` | `500` | Free credits per user per month ($5.00) |

---

## User Flows

### Flow 1: New User Gets Free Credits
1. User connects wallet → account created with 0 credits
2. User calls `GET /api/credits` → system detects no monthly allocation
3. System adds 500 credits ($5.00) → logs `free_monthly` transaction
4. If user has active instances → OpenRouter key limits updated

### Flow 2: User Spawns Instance
1. User calls `POST /api/instances/create`
2. System deducts $15 from USD balance (instance cost)
3. System calls OpenRouter `POST /api/v1/keys` → creates sub-key with limit = user's credits in USD
4. Sub-key stored in `openrouter_keys` table
5. Sub-key passed to Docker container as `OPENROUTER_API_KEY`
6. Container starts → OpenClaw uses sub-key for all AI requests

### Flow 3: User Chats (Credits Being Used)
1. User sends message via Telegram/WhatsApp → OpenClaw Gateway
2. OpenClaw calls OpenRouter with sub-key → AI model responds
3. OpenRouter deducts from sub-key's limit (token count × model price)
4. Every 60 seconds, `usage-sync.js` polls OpenRouter
5. Delta detected → credits deducted from user's DB balance
6. Usage record logged in `ai_usage_records`

### Flow 4: User Runs Out of Credits
1. OpenRouter returns HTTP 402 to OpenClaw (spending limit reached)
2. OpenClaw shows error to user in chat
3. Next sync cycle → key status set to `exhausted` in DB
4. User needs to buy more credits to continue

### Flow 5: User Buys More Credits
1. User calls `POST /api/credits/purchase` with a package ID
2. USD deducted from balance, credits added
3. System calls OpenRouter `PATCH /api/v1/keys/{hash}` → increases limit
4. Key status changed from `exhausted` → `active`
5. User can immediately continue chatting

### Flow 6: Instance Stopped
1. User calls `POST /api/instances/:id/stop`
2. Docker container stopped
3. System calls OpenRouter `DELETE /api/v1/keys/{hash}` → sub-key revoked
4. Key status set to `revoked` in DB
5. No more charges can occur on that key

---

## Money Flow

```
User                    SpawnClaw                 OpenRouter
 │                         │                          │
 │── Deposit $SPAWNCLAW ──→│                          │
 │   (crypto → USD)        │                          │
 │                         │── (has master balance) ──→│
 │                         │                          │
 │── Spawn Instance ──────→│── POST /api/v1/keys ────→│
 │   ($15 deducted)        │   (create sub-key $5)    │
 │                         │                          │
 │── Chat with AI ────────→│                          │
 │   (via OpenClaw)        │        ┌─────────────────│
 │                         │        │ OpenRouter uses  │
 │                         │        │ YOUR master      │
 │                         │        │ balance to pay   │
 │                         │        │ the AI provider  │
 │                         │        └─────────────────→│
 │                         │                          │
 │                         │←─ GET /api/v1/keys ──────│
 │                         │   (sync usage every 60s)  │
 │                         │                          │
 │←── Credits deducted ────│                          │
 │    (usage × 100)        │                          │
```

**Important:** Your OpenRouter master account balance must have enough funds to cover all user spending. If your master balance runs out, ALL sub-keys stop working.

---

## Deployment Checklist

1. **Create Management Key**
   - Go to https://openrouter.ai/settings/provisioning-keys
   - Create a new management key
   - Copy the key (shown once!)

2. **Add to Settings**
   - In admin panel → Settings
   - Set `OPENROUTER_PROVISIONING_KEY` = your management key

3. **Push Schema**
   ```bash
   cd apps/api
   npm run db:push
   ```

4. **Fund OpenRouter Account**
   - Add credits to your OpenRouter account at https://openrouter.ai/credits
   - This is the master balance that all sub-keys draw from

5. **Restart API Server**
   - The usage sync job starts automatically if `OPENROUTER_PROVISIONING_KEY` is set

6. **Verify**
   - Create a test instance → check OpenRouter dashboard for new sub-key
   - Send a message → check that credits decrease
   - Stop instance → check that key is revoked

---

## Fallback Behavior

If `OPENROUTER_PROVISIONING_KEY` is NOT configured:
- Instance creation falls back to the **shared platform key** (`OPENROUTER_API_KEY` env var)
- No per-user credit tracking or enforcement
- No usage sync job runs
- This is the pre-feature behavior (backward compatible)

---

## Edge Cases

| Scenario | What Happens |
|----------|-------------|
| OpenRouter API down during key creation | Instance creation falls back to shared key, logs warning |
| User has 0 credits when spawning | Sub-key created with $0.01 limit (minimum) |
| Sync detects more usage than user has credits | `deductUserCredits` throws → key marked `exhausted` |
| Instance stopped but key not cleaned up | Orphaned key still exists on OpenRouter (manual cleanup via admin panel) |
| User has multiple instances | Each instance has its own sub-key, all sharing the same credit pool |
| Monthly free credits allocated while instance running | Key limit updated automatically via PATCH |
