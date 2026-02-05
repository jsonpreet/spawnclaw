# Control Plane Backend API

Control Plane is the backend API that handles user requests, manages instances, and communicates with Spawn Agent on the compute VPS.

## Setup

1. Install dependencies:
```bash
npm install
```

2. **PostgreSQL:** Use any Postgres database (e.g. [Supabase](https://supabase.com), [Neon](https://neon.tech), or local). Run the schema from [../supabase/migrations/](../supabase/migrations/) in your DB (or use `npx drizzle-kit push` with `schema.js`). Set `DATABASE_URL` in `.env` (e.g. `postgres://user:password@localhost:5432/spawnclaw`).

3. Create `.env` file:
```bash
cp .env.example .env
```

4. Configure environment variables:
```
PORT=3000
SPAWN_AGENT_URL=http://your-compute-vps:4000
SPAWN_AGENT_SECRET=your-spawn-agent-secret
DATABASE_URL=postgres://user:password@host:5432/dbname
NODE_ENV=development
```

5. **Custom token deposit (for instance create):** Set treasury addresses and token config so users can deposit tokens and create instances (1 package = 1 create). Run the migration [../supabase/migrations/20250205120000_deposits_balance.sql](../supabase/migrations/20250205120000_deposits_balance.sql) or `npm run db:push`.
```
TREASURY_BASE=0x1,0x2,0x3,0x4,0x5
TREASURY_SOLANA=addr1,addr2,addr3,addr4,addr5
TOKEN_ADDRESS_BASE=
TOKEN_ADDRESS_SOLANA=
PACKAGE_TOKEN_AMOUNT=1000000
BASE_RPC_URL=https://mainnet.base.org
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```

## Running

Development:
```bash
npm run dev
```

Production:
```bash
npm start
```

## API Endpoints

### POST /api/instances/create
Creates a new AI agent instance. Requires at least 1 package balance (user must deposit tokens first; see POST /api/deposits/verify).

**Headers:**
- `Authorization: Bearer <wallet>`

**Body:**
```json
{
  "activator": "general",
  "channel": "telegram",
  "channelConfig": {
    "telegramBotToken": "123456789:ABCdefGHIjklMNOpqrSTUvwxYZ"
  },
  "selectedModels": []
}
```

**Response:**
```json
{
  "instanceId": "uuid-v4",
  "status": "running",
  "gatewayEndpoint": "ws://0.0.0.0:18789",
  "activator": "general",
  "channel": "telegram",
  "createdAt": "2024-02-05T12:00:00.000Z"
}
```

### GET /api/instances
List all instances for the authenticated user.

**Headers:**
- `Authorization: Bearer <userId>` (temporary, will be wallet-based in Phase 4)

**Response:**
```json
[
  {
    "id": "uuid-v4",
    "activator": "general",
    "channel": "telegram",
    "selectedModels": [],
    "status": "running",
    "gatewayEndpoint": "ws://0.0.0.0:18789",
    "createdAt": "2024-02-05T12:00:00:000Z"
  }
]
```

### GET /api/instances/:id
Get details of a specific instance.

**Headers:**
- `Authorization: Bearer <userId>` (temporary, will be wallet-based in Phase 4)

**Response:**
```json
{
  "id": "uuid-v4",
  "activator": "general",
  "channel": "telegram",
  "selectedModels": [],
  "status": "running",
  "gatewayEndpoint": "ws://0.0.0.0:18789",
  "channels": {
    "channel_type": "telegram",
    "allowlist": null
  }
}
```

### POST /api/instances/:id/stop
Stop a running instance.

**Headers:**
- `Authorization: Bearer <userId>` (temporary, will be wallet-based in Phase 4)

**Response:**
```json
{
  "instanceId": "uuid-v4",
  "status": "stopped",
  "stoppedAt": "2024-02-05T12:05:00.000Z"
}
```

### POST /api/instances/:id/status
Check the current status of an instance.

**Headers:**
- `Authorization: Bearer <userId>` (temporary, will be wallet-based in Phase 4)

**Response:**
```json
{
  "instanceId": "uuid-v4",
  "status": "running",
  "gatewayEndpoint": "ws://0.0.0.0:18789",
  "lastChecked": "2024-02-05T12:05:00.000Z"
}
```

### GET /api/balance
Returns token balance and package count for the authenticated user.

**Headers:** `Authorization: Bearer <wallet>`

**Response:** `{ balance, packages }`

### GET /api/treasury
Returns treasury addresses for Base and Solana (no auth). Used by frontend to show deposit addresses.

**Response:** `{ base: string[], solana: string[] }`

### POST /api/deposits/verify
Verifies an on-chain token transfer and credits the user's balance. Idempotent per tx hash.

**Headers:** `Authorization: Bearer <wallet>`

**Body:** `{ chain: 'base' | 'solana', txHash: string }`

**Response:** `{ balance, packages, credited, alreadyCredited? }`

### GET /health
Health check endpoint (no auth required).

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-02-05T12:00:00:00:000Z",
  "database": {
    "count": 0
  }
}
```

### PATCH /api/admin/users/:id/block
Block or unblock a user (admin only).

**Headers:**
- `Authorization: Bearer <ADMIN_SECRET>`

**Body:**
```json
{
  "blocked": true,
  "reason": "Optional reason"
}
```
Set `blocked: false` to unblock (clears `blocked_at` and `blocked_reason`).

**Response:**
```json
{
  "userId": "uuid",
  "blocked": true,
  "blockedAt": "2024-02-05T12:00:00.000Z"
}
```
Requires `ADMIN_SECRET` or `CONTROL_PLANE_ADMIN_SECRET` in env.

## Database Schema

### users
```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  wallet_address TEXT UNIQUE NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  package_type TEXT DEFAULT 'starter',
  has_paid INTEGER DEFAULT 0
);
```

### instances
```sql
CREATE TABLE instances (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  activator TEXT DEFAULT 'general',
  channel TEXT NOT NULL,
  channel_config TEXT,
  selected_models TEXT DEFAULT '[]',
  gateway_endpoint TEXT,
  container_id TEXT,
  status TEXT DEFAULT 'pending',
  memory TEXT DEFAULT '512m',
  cpus TEXT DEFAULT '1',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users (id)
);
```

### instances_channels
```sql
CREATE TABLE instances_channels (
  id TEXT PRIMARY KEY,
  instance_id TEXT NOT NULL,
  channel_type TEXT NOT NULL,
  token TEXT,
  allowlist TEXT,
  FOREIGN KEY (instance_id) REFERENCES instances (id) ON DELETE CASCADE
);
```

### Indexes
```sql
CREATE INDEX IF NOT EXISTS idx_users_wallet ON users(wallet_address);
CREATE INDEX IF NOT EXISTS idx_instances_user ON instances(user_id);
CREATE INDEX IF NOT EXISTS idx_instances_status ON instances(status);
```

## Authentication

Currently uses simple Bearer token for userId (temporary). In Phase 4, this will be replaced with wallet-based authentication.

## Error Responses

All endpoints return standard error responses:

```json
{
  "error": "Descriptive error message"
}
```

Common HTTP status codes:
- `400` - Bad Request (missing/invalid parameters)
- `401` - Unauthorized (missing/invalid token)
- `404` - Not Found (resource doesn't exist)
- `500` - Internal Server Error

## Deployment

### Production Considerations

1. **Database:**
   - Use a managed Postgres (e.g. Supabase, Neon) or persistent Postgres with `DATABASE_URL`
   - Run schema via [../supabase/migrations/](../supabase/migrations/) or `npm run db:push`
   - Add backup strategy
2. **Environment:** 
   - Set `NODE_ENV=production`
   - Use HTTPS with reverse proxy (nginx/caddy)
   - Use strong secrets manager
3. **Security:**
   - Configure firewall rules (allow only Control Plane IP)
   - Use SPAWN_AGENT_SECRET for authentication
   - Validate all user inputs
4. **Monitoring:**
   - Add logging (winston/pino)
   - Add metrics (prometheus/grafana)
   - Add error tracking (sentry)
5. **Scaling:**
   - Scale Postgres (read replicas, connection pooling) if needed
   - Add load balancing (nginx/haproxy)
   - Add auto-scaling (k8s/hpa)

### Migration Path

To modify database schema:
1. Create migration script: `migrations/001_add_billing_plan.sql`
2. Update `init-db.js` to run migrations
3. Add migration version tracking to database

## Development

### Adding New Endpoints

1. Create migration script: `migrations/001_add_billing_plan.sql`
2. Update init-db.js to execute migrations
3. Add endpoint: `GET /api/health`
4. Add endpoint: `POST /api/instances/:id/status`

### Database Queries

### User Management
- `SELECT * FROM users WHERE wallet_address = ?`
- `SELECT * FROM instances WHERE user_id = ? ORDER BY created_at DESC`
- `SELECT * FROM instances WHERE id = ? AND user_id = ?`

### Instance Operations

- Create: `INSERT INTO instances (...) VALUES (...)`
- Stop: `UPDATE instances SET status = 'stopped' WHERE id = ? AND user_id = ?`
- Status: `UPDATE instances SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?`

### Status Polling

Poll every 3 seconds for pending/initializing instances:
- `SELECT id, status FROM instances WHERE user_id = ? AND status IN (?, ?)`
- Update status based on actual status from Spawn Agent

### Channel Operations

- Create: `INSERT INTO instances_channels (...) VALUES (...)`
- Get: `SELECT * FROM instances_channels WHERE instance_id = ?`

## Testing Checklist

- [ ] Initialize database
- [ ] Test user creation
- [ ] Test instance creation
- [ ] Test instance listing
- [ ] Test instance stop
- [ ] Test status polling
- [ ] Test error handling throughout

## Next Steps (Phase 4: Payments & Wallet Integration)

- [ ] Wallet signature verification
- [ ] Payment integration ($10 package)
- [ ] Usage tracking
- [ ] Billing system
- [ ] Rate limiting
- [ ] User registration flow
