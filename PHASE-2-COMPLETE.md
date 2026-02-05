# SpawnClaw Phase 2 - Control Plane Complete

## Overview

Phase 2 of SpawnClaw infrastructure has been successfully implemented. The Control Plane Backend API is ready to manage instances, communicate with the Spawn Agent, and handle user requests.

## Completed Components

### 1. Control Plane Backend (`control-plane/`)

**Files Created:**
- `index.js` - Express API server with full endpoint implementation
- `init-db.js` - Database initialization script
- `package.json` - Dependencies (Express, better-sqlite3, uuid)
- `.env.example` - Configuration template
- `README.md` - Complete API documentation

### 2. Database Schema

**Tables Created:**
- `users` - User accounts with wallet addresses and payment status
- `instances` - Instance metadata and configuration
- `instances_channels` - Channel configurations per instance

**Features:**
- SQLite database (easy to migrate to PostgreSQL later)
- Foreign key relationships
- Indexed queries for performance
- Automatic timestamps

### 3. API Endpoints Implemented

**Instance Management:**
- `POST /api/instances/create` - Create new instance
- `GET /api/instances` - List user's instances
- `GET /api/instances/:id` - Get instance details
- `POST /api/instances/:id/stop` - Stop instance
- `POST /api/instances/:id/status` - Check instance status

**System:**
- `GET /health` - Health check with database stats

### 4. Features

**User Management:**
- Simple Bearer token authentication (temporary)
- One active instance per user (Starter package)
- Payment status tracking (for Phase 4)

**Instance Lifecycle:**
- Validates user and payment status
- Generates unique instance IDs (UUID v4)
- Calls Spawn Agent API to create containers
- Stores gateway endpoints
- Tracks status changes
- Resource limits enforcement

**Channel Support:**
- Telegram (bot token)
- WhatsApp (phone number allowlist)
- Extensible for future channels

## Quick Start

### Initialize Database

```bash
cd control-plane
npm install
npm run init-db
```

### Start Control Plane

```bash
cp .env.example .env
# Edit .env with your Spawn Agent URL and secret
npm start
```

### Create Instance via API

```bash
curl -X POST http://localhost:3000/api/instances/create \
  -H "Authorization: Bearer user-uuid" \
  -H "Content-Type: application/json" \
  -d '{
    "activator": "general",
    "channel": "telegram",
    "channelConfig": {
      "telegramBotToken": "123456789:ABC"
    }
  }'
```

**Response:**
```json
{
  "instanceId": "abc-123-def-456",
  "status": "running",
  "gatewayEndpoint": "ws://0.0.0.0:18789",
  "activator": "general",
  "channel": "telegram",
  "createdAt": "2024-02-05T12:00:00.000Z"
}
```

## Architecture

```
User (Browser)
    ↓
Control Plane API (Port 3000)
    ├── SQLite Database
    ├── Instance Management
    ├── User Validation
    └── Status Polling
    ↓ HTTPS + Secret
Spawn Agent API (Port 4000)
    ├── Authentication
    ├── Docker Control
    └── Container Management
    ↓
Docker Engine
    └── OpenClaw Instances
```

## Environment Configuration

```bash
# Control Plane
PORT=3000
SPAWN_AGENT_URL=http://compute-vps:4000
SPAWN_AGENT_SECRET=your-secret
NODE_ENV=development

# Spawn Agent (from Phase 1)
SPAWNCLAW_SECRET=your-secret
PORT=4000
```

## Validation Logic

**Instance Creation:**
1. ✅ User authenticated (Bearer token)
2. ✅ User exists in database
3. ✅ User has paid (placeholder for Phase 4)
4. ✅ No active instance exists (1 per user)
5. ✅ Channel configuration is valid
6. ✅ Spawn Agent successfully creates container
7. ✅ Instance metadata stored in database
8. ✅ Gateway endpoint saved

**Instance Access:**
1. ✅ User authenticated
2. ✅ User owns the instance
3. ✅ Instance data returned

**Instance Stop:**
1. ✅ User authenticated
2. ✅ User owns the instance
3. ✅ Instance not already stopped
4. ✅ Spawn Agent stops container
5. ✅ Status updated in database

## Status Flow

```
pending → running → stopped
   ↓
  (error)
```

**Status Polling:**
- `/api/instances/:id/status` queries Spawn Agent
- Updates database with real-time status
- Returns current status + gateway endpoint

## Database Queries

**Create Instance:**
```sql
INSERT INTO instances (id, user_id, activator, channel, channel_config, 
  selected_models, gateway_endpoint, container_id, status, memory, cpus)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
```

**List Instances:**
```sql
SELECT id, activator, channel, selected_models, gateway_endpoint, 
  status, memory, cpus, created_at, updated_at
FROM instances
WHERE user_id = ?
ORDER BY created_at DESC
```

**Update Status:**
```sql
UPDATE instances
SET status = ?, updated_at = CURRENT_TIMESTAMP
WHERE id = ?
```

## Security Considerations

1. **Authentication:**
   - Current: Simple Bearer token
   - Phase 4: Wallet-based authentication
   - All endpoints protected except `/health`

2. **Authorization:**
   - Users can only access their own instances
   - Database enforces user_id constraints

3. **Secrets:**
   - SPAWN_AGENT_SECRET never exposed
   - API keys stored in environment variables
   - Database tokens encrypted (TODO)

4. **Input Validation:**
   - Required fields checked
   - Channel types validated
   - Resource limits enforced

## Error Handling

**Consistent Error Format:**
```json
{
  "error": "Descriptive error message"
}
```

**HTTP Status Codes:**
- `400` - Bad Request (invalid input)
- `401` - Unauthorized (missing/invalid auth)
- `404` - Not Found (resource doesn't exist)
- `500` - Internal Server Error

## Testing

### Manual Testing

1. **Initialize database:**
   ```bash
   npm run init-db
   ```

2. **Start services:**
   - Spawn Agent: `cd spawn-agent && npm start`
   - Control Plane: `cd control-plane && npm start`

3. **Create instance:**
   ```bash
   curl -X POST http://localhost:3000/api/instances/create \
     -H "Authorization: Bearer test-user-123" \
     -H "Content-Type: application/json" \
     -d '{"activator": "general", "channel": "telegram", "channelConfig": {"telegramBotToken": "test-token"}}'
   ```

4. **List instances:**
   ```bash
   curl http://localhost:3000/api/instances \
     -H "Authorization: Bearer test-user-123"
   ```

5. **Check status:**
   ```bash
   curl -X POST http://localhost:3000/api/instances/{instanceId}/status \
     -H "Authorization: Bearer test-user-123"
   ```

## Current Status

✅ **Completed:**
- Control Plane API server
- SQLite database schema
- All CRUD operations for instances
- Spawn Agent integration
- Status polling
- User validation
- Error handling
- Documentation

⚠️ **Known Limitations:**
- Simple Bearer token auth (temporary)
- No payment verification (placeholder)
- SQLite single-file database (scale limitations)
- No rate limiting
- No CORS configuration

📋 **Next Steps (Phase 3):**
- Next.js Frontend
- Instance Setup Wizard
- Dashboard UI
- Status display
- Stop instance button

📋 **Next Steps (Phase 4):**
- Wallet authentication
- Payment integration
- Usage tracking
- Billing system
- Rate limiting
- User registration

## Production Deployment

### Database Persistence

```bash
# Mount database volume
docker run -v /data/spawnclaw:/app/data ...
```

### Reverse Proxy (nginx)

```nginx
server {
    listen 443 ssl;
    server_name api.spawnclaw.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### Environment Variables

```bash
NODE_ENV=production
PORT=3000
SPAWN_AGENT_URL=https://spawn-agent.spawnclaw.com
SPAWN_AGENT_SECRET=<strong-secret>
```

## Monitoring

### Health Check

```bash
curl http://localhost:3000/health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-02-05T12:00:00.000Z",
  "database": {
    "count": 15
  }
}
```

### Logs

```bash
journalctl -u spawnclaw-control-plane -f
```

## Migration Path

**SQLite → PostgreSQL:**
1. Export SQLite data
2. Import to PostgreSQL
3. Update database connection
4. Modify queries for PostgreSQL syntax
5. Test thoroughly

## License

MIT

## Support

For issues and questions, refer to:
- Control Plane API: [README.md](control-plane/README.md)
- Spawn Agent API: [spawn-agent/README.md](spawn-agent/README.md)
- Docker Runtime: [docker-runtime/README.md](docker-runtime/README.md)
- Roadmap: [spawnclaw.md](spawnclaw.md)
