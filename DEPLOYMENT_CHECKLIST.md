# SpawnClaw Deployment Checklist

## ✅ COMPLETED TASKS

### 1. Environment Configuration

All services now use the same secret: `34042aa7d7f34ccc9232a3be490a2399565e402617f343c8`

**Files Updated:**

- ✅ `spawn-agent/.env` - Already had correct secret
- ✅ `apps/api/.env.local` - Updated to match spawn-agent
- ✅ `apps/web/.env.local` - Added `NEXT_PUBLIC_SPAWNCLAW_SECRET` and `NEXT_PUBLIC_SPAWN_AGENT_URL`

**Current Configuration:**

```bash
# spawn-agent/.env (running on 173.249.24.210:4000)
SPAWNCLAW_SECRET=34042aa7d7f34ccc9232a3be490a2399565e402617f343c8
PORT=4000
GATEWAY_PORT_START=18790
GATEWAY_PORT_END=18850
PUBLIC_HOST=173.249.24.210

# apps/api/.env.local (running on 173.249.24.210:6702)
SPAWN_AGENT_URL=http://localhost:4000
SPAWN_AGENT_SECRET=34042aa7d7f34ccc9232a3be490a2399565e402617f343c8
DATABASE_URL=postgresql://...

# apps/web/.env.local (Next.js frontend)
NEXT_PUBLIC_API_URL=http://173.249.24.210:6702
# Use 127.0.0.1 for internal communication between frontend and spawn-agent
NEXT_PUBLIC_SPAWN_AGENT_URL=http://127.0.0.1:4000
NEXT_PUBLIC_SPAWNCLAW_SECRET=34042aa7d7f34ccc9232a3be490a2399565e402617f343c8
NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID=a4e71ff4-ddcd-49f8-a27b-3e88d539abf7
```

### 2. Database Verification

✅ Database `compute_providers` table already has the correct secret matching all services

```sql
-- Verified provider:
id: vmi3052454-eu
name: Contabo VPS 10
type: docker
url: http://173.249.24.210:4000
secret: 34042aa7d7f34ccc9232a3be490a2399565e402617f343c8
```

---

## 🚀 NEXT STEPS (TO DO ON SERVER)

### 1. Rebuild Docker Runtime Image

**SSH into your server (173.249.24.210) and run:**

```bash
cd /opt/spawnclaw
bash scripts/deploy-vps.sh
```

Or manually:

```bash
cd /opt/spawnclaw
git pull
docker build --no-cache -t spawnclaw-runtime ./docker-runtime
```

**Important:** Use `--no-cache` so the updated entrypoint is included. Verify:

```bash
docker run --rm spawnclaw-runtime grep -q skip-health /opt/openclaw/entrypoint.sh && echo "OK"
```

This ensures the latest fixes are included:

- ✅ **Fixed OOM Error**: Added `NODE_OPTIONS="--max-old-space-size=8192"`
- ✅ **Fixed onboard failure**: `--skip-health` (gateway not started yet in Docker)
- ✅ OpenRouter API key bug fix (removed broken `eval`)
- ✅ Slack auto-configuration
- ✅ Telegram open mode support

### 2. Update Frontend Code

**On the server:**

```bash
cd apps/web
git pull
npm run build
pm2 restart spawnclaw-web
```

This fixes the API client issue:

- ✅ **Fixed Fetch Error**: Now uses relative `/api/proxy` path instead of absolute URL
- ✅ **Fixed Proxy Connection**: Changed `NEXT_PUBLIC_SPAWN_AGENT_URL` to `http://127.0.0.1:4000` to fix connection refused errors

### 3. Restart Services

**On the server, restart all services:**

```bash
# Restart spawn-agent (to pick up any env changes, though not strictly needed for docker build)
pm2 restart spawn-agent

# Restart API
pm2 restart spawnclaw-api
```

### 4. Test the Flow

Once services are restarted:

1. **Test Analytics Dashboard**
   - Visit: `http://173.249.24.210:6702/dashboard/analytics` (or your domain)
   - Should show instance summary and analytics

2. **Test Instance Creation**
   - Create a Telegram instance (test pairing mode)
   - Create a WhatsApp instance (test QR generation)
   - Create a Slack instance
   - Verify no 403 errors

3. **Test Pairing Requests**
   - For Telegram: Send `/pair` command to bot
   - Should see pairing request in Channel Settings

4. **Test WhatsApp QR**
   - After creating WhatsApp instance
   - Click "Show QR Code" in Channel Settings
   - QR should appear

---

## 🔧 ARCHITECTURE OVERVIEW

```
┌─────────────────┐
│   Frontend      │
│  (Next.js)      │
│  Port: 3000     │
└────────┬────────┘
         │
         ├──────────────────────┐
         │                      │
         ▼                      ▼
┌─────────────────┐    ┌─────────────────┐
│   API Server    │    │  /api/proxy     │
│  Port: 6702     │    │  (Next.js API)  │
└────────┬────────┘    └────────┬────────┘
         │                      │
         │                      ├─────────────┐
         │                      │             │
         ▼                      ▼             ▼
┌─────────────────┐    ┌─────────────────┐  │
│   Database      │    │  Spawn Agent    │  │
│  (PostgreSQL)   │    │  Port: 4000     │  │
└─────────────────┘    └────────┬────────┘  │
                                │            │
                                ▼            │
                       ┌─────────────────┐   │
                       │  Docker Runtime │   │
                       │  (Containers)   │   │
                       └─────────────────┘   │
                                             │
                       Routes to spawn-agent:│
                       - /pairing/*          │
                       - /whatsapp/*         │
                       - /analytics/*        │
                       - /logs/*             │
                       - /status/*           │
                       - /restart            │
                                             │
                       Otherwise routes to   │
                       main API              │
                       ─────────────────────┘
```

**Key Points:**

- Frontend at `http://173.249.24.210:6702` connects to both services
- API proxy route intelligently routes requests
- All services share the same secret for authentication
- Analytics dashboard fetches from spawn-agent via proxy

---

## 📋 FEATURES IMPLEMENTED

### ✅ Analytics Dashboard

- **Location:** `/dashboard/analytics`
- **Features:**
  - Summary cards (instances, messages, success rate, errors)
  - Per-instance detailed analytics
  - Message count, error tracking, tool usage
  - Channel activity breakdown
  - Last 7 days activity chart
  - Auto-refresh every 30s

### ✅ Slack Channel Support

- **Database:** Enabled in channels table
- **Config:** Requires `SLACK_BOT_TOKEN` + `SLACK_APP_TOKEN`
- **Runtime:** Auto-configured in `entrypoint.sh`

### ✅ WhatsApp QR Code Setup

- **UI:** Added to create wizard
- **Flow:** Select WhatsApp → Create instance → View QR in settings
- **Optional:** `allowedPhone` for allowlist

### ✅ Telegram Security Modes

- **Pairing Mode** (default): Users send `/pair` for access
- **Open Mode**: Set `TELEGRAM_ALLOW_ALL=true` in config

### 🐛 Bug Fixes Applied

1. **OOM Error** - Increased Node.js max heap size in `entrypoint.sh`
2. **OpenRouter API Key** - Fixed `eval` stripping quotes in `entrypoint.sh`
3. **403 Forbidden** - Matched secrets across all services
4. **JSX Syntax** - Removed duplicate closing tags in create page
5. **Proxy API** - Created `/api/proxy/route.ts` for intelligent routing
6. **API Client** - Updated to use relative paths for proxy requests
7. **Proxy Connection** - Switched spawn-agent URL to localhost

---

## 🧪 TESTING CHECKLIST

Once server is updated and restarted:

- [ ] Can access analytics dashboard without errors
- [ ] Can create Telegram instance (pairing mode)
- [ ] Can create Telegram instance (open mode)
- [ ] Can create WhatsApp instance
- [ ] Can create Slack instance
- [ ] Can see pairing requests in Channel Settings
- [ ] Can generate WhatsApp QR code
- [ ] Analytics shows instance data
- [ ] No 403 errors in browser console
- [ ] Docker logs are being parsed correctly

---

## 📝 NOTES

- **Local Development:** Frontend can run locally, but points to server APIs
- **Database:** Already properly seeded with updated channel configs
- **Docker Image:** Must be rebuilt on server (where Docker daemon runs)
- **Secrets:** All services now use the same secret for authentication

---

## 🆘 TROUBLESHOOTING

### If you still get 403 errors:

1. Check spawn-agent logs:

   ```bash
   pm2 logs spawn-agent
   ```

2. Verify secret is loaded:

   ```bash
   cat /path/to/spawn-agent/.env | grep SPAWNCLAW_SECRET
   ```

3. Test spawn-agent directly:
   ```bash
   curl -H "Authorization: Bearer 34042aa7d7f34ccc9232a3be490a2399565e402617f343c8" \
     http://127.0.0.1:4000/analytics/summary/all
   ```

### If Docker containers fail to start (OOM):

1. Check if runtime image was rebuilt:

   ```bash
   docker images | grep spawnclaw-runtime
   ```

2. Verify memory setting in entrypoint:
   ```bash
   docker run --rm spawnclaw-runtime cat /opt/openclaw/entrypoint.sh | grep NODE_OPTIONS
   ```

---

**Last Updated:** Feb 11, 2026  
**Status:** Connectivity fix applied, ready for server deployment
