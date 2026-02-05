# SpawnClaw V2 - Multi-Provider Compute Architecture

## Overview

SpawnClaw V2 introduces a multi-provider compute architecture that enables deploying AI agent instances across different infrastructure providers: Docker containers, Proxmox VMs/LXC, and Hetzner Cloud VPS.

This upgrade transforms SpawnClaw from a single Docker-based system to a scalable, resilient platform with provider failover, load balancing, and geographic distribution capabilities.

---

## Architecture

### V1 Architecture (Docker Only)

```
User Browser
    ↓
Frontend (Next.js)
    ↓
Control Plane API
    ↓
Spawn Agent (single VPS)
    ↓
Docker Engine
    ↓
Containers
```

### V2 Architecture (Multi-Provider)

```
                    User Browser
                         ↓
                  Frontend (Next.js)
                         ↓
              ┌─────────────────────────┐
              │     Control Plane       │
              │  ┌───────────────────┐  │
              │  │   ComputePool     │  │
              │  │   (Scheduler)     │  │
              │  └─────────┬─────────┘  │
              └────────────┼────────────┘
                           │
         ┌─────────────────┼─────────────────┐
         ↓                 ↓                 ↓
   ┌───────────┐    ┌───────────┐    ┌───────────┐
   │  Docker   │    │  Proxmox  │    │  Hetzner  │
   │ Provider  │    │ Provider  │    │ Provider  │
   └─────┬─────┘    └─────┬─────┘    └─────┬─────┘
         ↓                ↓                 ↓
   ┌───────────┐    ┌───────────┐    ┌───────────┐
   │Containers │    │ VMs / LXC │    │   VPS     │
   └───────────┘    └───────────┘    └───────────┘
```

---

## Branch Structure

```
main
├── Compute provider abstraction layer
├── DockerProvider (wraps existing spawn-agent)
├── ComputePool registry with scheduling
└── Updated control-plane

feature/proxmox
└── ProxmoxProvider for self-hosted infrastructure

feature/hetzner
└── HetznerProvider for Hetzner Cloud VPS
```

---

## Core Components

### 1. ComputeProviderInterface

Abstract base class that all providers must implement.

**Location:** `control-plane/providers/interface.js`

```javascript
class ComputeProviderInterface {
  async spawn(config)      // Create new instance
  async stop(instanceId)   // Stop and remove instance
  async status(instanceId) // Get instance status
  async list()             // List all instances
  async health()           // Provider health check
  async capacity()         // Available capacity
  async restart(instanceId)// Restart instance
  async logs(instanceId)   // Get instance logs
  async exec(instanceId, cmd) // Execute command
}
```

### 2. ComputePool

Registry and orchestrator for managing multiple providers.

**Location:** `control-plane/providers/compute-pool.js`

**Features:**
- Register/unregister providers dynamically
- Select best provider based on scheduling strategy
- Automatic failover to alternative providers
- Track instance-to-provider mapping
- Aggregate health and capacity metrics

### 3. Providers

| Provider | Type | Location | Use Case |
|----------|------|----------|----------|
| DockerProvider | Container | `providers/docker.js` | Default, dev, testing |
| ProxmoxProvider | VM/LXC | `providers/proxmox.js` | Self-hosted, high-density |
| HetznerProvider | VPS | `providers/hetzner.js` | Cloud scaling, multi-region |

---

## Scheduling Strategies

Set via `SCHEDULER_STRATEGY` environment variable:

| Strategy | Description |
|----------|-------------|
| `priority_first` | Use provider with highest priority (default) |
| `capacity_balanced` | Use provider with most available capacity |
| `cost_optimized` | Use cheapest provider first |
| `round_robin` | Rotate between available providers |
| `random` | Random selection |
| `region_preferred` | Prefer specific region, fallback to any |

---

## Installation

### Step 1: Update Main Branch

The main branch already includes the compute pool abstraction with Docker provider.

```bash
cd spawnclaw
git pull origin main

# Install dependencies
cd control-plane
npm install

# Run database migration
psql $DATABASE_URL < ../supabase/migrations/20250206000000_add_provider_columns.sql
```

### Step 2: Add Proxmox Support (Optional)

```bash
git merge feature/proxmox
```

### Step 3: Add Hetzner Support (Optional)

```bash
git merge feature/hetzner
```

---

## Configuration

### Environment Variables

Add to `control-plane/.env`:

```bash
# ===========================================
# COMPUTE POOL SETTINGS
# ===========================================

# Scheduler Strategy
# Options: priority_first, capacity_balanced, cost_optimized, round_robin, random
SCHEDULER_STRATEGY=priority_first
DEFAULT_REGION=default

# ===========================================
# DOCKER PROVIDER (Default)
# ===========================================

SPAWN_AGENT_URL=http://localhost:4000
SPAWN_AGENT_SECRET=your-spawn-agent-secret
DOCKER_PROVIDER_ENABLED=true
DOCKER_PROVIDER_PRIORITY=5
DOCKER_PROVIDER_MAX_INSTANCES=50
DOCKER_PROVIDER_REGION=default
DOCKER_PROVIDER_COST=0.01

# ===========================================
# PROXMOX PROVIDER (Optional)
# ===========================================

PROXMOX_ENABLED=false
PROXMOX_HOST=https://192.168.1.100:8006
PROXMOX_TOKEN_ID=root@pam!spawnclaw
PROXMOX_TOKEN_SECRET=xxxx-xxxx-xxxx-xxxx
PROXMOX_NODE=pve
PROXMOX_STORAGE=local-lvm
PROXMOX_TEMPLATE_VMID=100
PROXMOX_START_VMID=200
PROXMOX_MAX_INSTANCES=100
PROXMOX_PRIORITY=10
PROXMOX_REGION=local
PROXMOX_COST=0.005

# ===========================================
# HETZNER CLOUD PROVIDER (Optional)
# ===========================================

HETZNER_ENABLED=false
HETZNER_API_TOKEN=your-hetzner-api-token
HETZNER_LOCATION=fsn1
HETZNER_SERVER_TYPE=cx11
HETZNER_SSH_KEY_ID=your-ssh-key-id
HETZNER_MAX_INSTANCES=100
HETZNER_PRIORITY=3
HETZNER_REGION=eu-central
HETZNER_COST=0.005
```

---

## Database Schema

### New Columns (instances table)

```sql
ALTER TABLE instances ADD COLUMN provider_id TEXT DEFAULT 'docker-default';
ALTER TABLE instances ADD COLUMN server_ip TEXT;
ALTER TABLE instances ADD COLUMN provider_instance_id TEXT;
```

### New Tables

```sql
-- Provider registry
CREATE TABLE compute_providers (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  config JSONB,
  region TEXT DEFAULT 'default',
  priority INTEGER DEFAULT 0,
  enabled BOOLEAN DEFAULT true,
  max_instances INTEGER DEFAULT 100,
  cost_per_hour NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Provider metrics for scheduling
CREATE TABLE provider_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT REFERENCES compute_providers(id),
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  active_instances INTEGER DEFAULT 0,
  cpu_usage NUMERIC,
  memory_usage NUMERIC,
  avg_startup_time INTEGER,
  error_rate NUMERIC
);
```

---

## API Endpoints

### Existing Endpoints (Updated)

| Endpoint | Change |
|----------|--------|
| `POST /api/instances/create` | Now returns `providerId`, `providerType` |
| `POST /api/instances/:id/stop` | Routes to correct provider |
| `POST /api/instances/:id/status` | Routes to correct provider |
| `GET /api/instances` | Includes `providerId`, `serverIp` |

### New Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/compute/providers` | GET | List all registered providers |
| `/api/compute/capacity` | GET | Get total capacity across all providers |
| `/api/compute/health` | GET | Health status of all providers |
| `/api/admin/providers/:id/enable` | PATCH | Enable/disable a provider |

### Example Responses

**GET /api/compute/providers**
```json
{
  "providers": [
    {
      "id": "docker-default",
      "name": "Default Docker Provider",
      "type": "docker",
      "region": "default",
      "priority": 5,
      "enabled": true,
      "maxInstances": 50
    },
    {
      "id": "proxmox-default",
      "name": "Proxmox Provider",
      "type": "proxmox",
      "region": "local",
      "priority": 10,
      "enabled": true,
      "maxInstances": 100
    }
  ]
}
```

**GET /api/compute/capacity**
```json
{
  "available": 120,
  "total": 150,
  "used": 30,
  "providers": {
    "docker-default": { "available": 45, "total": 50, "used": 5 },
    "proxmox-default": { "available": 75, "total": 100, "used": 25 }
  }
}
```

**GET /api/compute/health**
```json
{
  "status": "ok",
  "timestamp": "2025-02-06T12:00:00.000Z",
  "providers": {
    "docker-default": { "status": "ok", "details": { "spawnAgent": "ok" } },
    "proxmox-default": { "status": "ok", "details": { "node": "pve" } }
  },
  "summary": { "total": 2, "healthy": 2, "unhealthy": 0 }
}
```

---

## Provider Details

### Docker Provider

**Description:** Wraps the existing spawn-agent API for Docker container management.

**Startup Time:** ~10 seconds

**Best For:** Development, testing, default fallback

**Configuration:**
```bash
SPAWN_AGENT_URL=http://localhost:4000
SPAWN_AGENT_SECRET=your-secret
DOCKER_PROVIDER_ENABLED=true
```

---

### Proxmox Provider

**Description:** Creates LXC containers or full VMs on Proxmox VE.

**Startup Time:** 30-120 seconds (LXC faster than VM)

**Best For:** Self-hosted infrastructure, high-density deployments

**Features:**
- LXC containers (lightweight, fast)
- Full VMs via template cloning (better isolation)
- Automatic VMID allocation
- IP address detection
- Automated OpenClaw installation
- systemd service setup

**Configuration:**
```bash
PROXMOX_ENABLED=true
PROXMOX_HOST=https://192.168.1.100:8006
PROXMOX_TOKEN_ID=root@pam!spawnclaw
PROXMOX_TOKEN_SECRET=xxxx-xxxx-xxxx-xxxx
PROXMOX_NODE=pve
PROXMOX_STORAGE=local-lvm
```

**Creating API Token in Proxmox:**
1. Go to Datacenter → Permissions → API Tokens
2. Add new token for root@pam (or dedicated user)
3. Uncheck "Privilege Separation" for full access
4. Copy Token ID and Secret

---

### Hetzner Provider

**Description:** Creates VPS instances on Hetzner Cloud using their API.

**Startup Time:** ~30 seconds

**Best For:** Cloud scaling, multi-region, pay-per-use

**Features:**
- Fast provisioning
- Multiple EU and US locations
- cloud-init automation
- Automatic firewall setup
- SSH key injection
- Server resize capability

**Locations:**
| Code | Location |
|------|----------|
| fsn1 | Falkenstein, Germany |
| nbg1 | Nuremberg, Germany |
| hel1 | Helsinki, Finland |
| ash | Ashburn, USA |
| hil | Hillsboro, USA |

**Server Types:**
| Type | vCPU | RAM | Cost/mo |
|------|------|-----|---------|
| cx11 | 1 | 2GB | €3.29 |
| cx21 | 2 | 4GB | €5.83 |
| cx31 | 2 | 8GB | €10.59 |
| cx41 | 4 | 16GB | €18.59 |

**Configuration:**
```bash
HETZNER_ENABLED=true
HETZNER_API_TOKEN=your-api-token
HETZNER_LOCATION=fsn1
HETZNER_SERVER_TYPE=cx11
HETZNER_SSH_KEY_ID=12345
```

**Getting API Token:**
1. Go to https://console.hetzner.cloud
2. Select project → Security → API Tokens
3. Generate new token with Read & Write permissions

---

## Usage Examples

### Create Instance (Auto-Provider Selection)

```javascript
// Control plane automatically selects best provider
const response = await fetch('/api/instances/create', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer <wallet>',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    activator: 'general',
    channel: 'telegram',
    channelConfig: { telegramBotToken: '123:ABC' }
  })
});

const result = await response.json();
// {
//   instanceId: 'uuid',
//   status: 'running',
//   gatewayEndpoint: 'ws://ip:18789',
//   providerId: 'proxmox-default',
//   providerType: 'proxmox'
// }
```

### Check Provider Capacity

```javascript
const response = await fetch('/api/compute/capacity');
const capacity = await response.json();

if (capacity.available < 10) {
  console.warn('Low capacity across providers!');
}
```

### Disable a Provider (Admin)

```javascript
await fetch('/api/admin/providers/hetzner-default/enable', {
  method: 'PATCH',
  headers: {
    'Authorization': 'Bearer <ADMIN_SECRET>',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ enabled: false })
});
```

---

## Provider Selection Logic

The ComputePool selects providers in this order:

1. **Filter:** Remove disabled providers
2. **Filter:** Remove providers with no capacity
3. **Filter:** Apply region preference (if specified)
4. **Sort:** Apply scheduling strategy
5. **Select:** Return highest-ranked provider
6. **Failover:** If spawn fails, try next available provider

```javascript
// Simplified selection logic
async selectProvider(requirements) {
  const available = [];

  for (const [id, entry] of this.providers) {
    if (!entry.enabled) continue;
    if (requirements.excludeProvider === id) continue;

    const capacity = await entry.provider.capacity();
    if (capacity.available > 0) {
      available.push({ id, provider: entry.provider, capacity });
    }
  }

  return this.applyStrategy(available, requirements);
}
```

---

## Failover Behavior

When a spawn fails on the selected provider:

1. Error is logged
2. Provider is temporarily marked for retry backoff
3. Next available provider is selected
4. Spawn is retried on alternative provider
5. If all providers fail, error is returned to user

```javascript
// Automatic failover in ComputePool.spawn()
try {
  return await selected.provider.spawn(config);
} catch (error) {
  console.error(`Spawn failed on ${selected.id}, trying alternative`);

  const alternative = await this.selectProvider({
    ...requirements,
    excludeProvider: selected.id
  });

  if (alternative) {
    return await alternative.provider.spawn(config);
  }

  throw error;
}
```

---

## Monitoring

### Health Check Endpoint

```bash
curl http://localhost:3000/health
```

Response:
```json
{
  "status": "ok",
  "timestamp": "2025-02-06T12:00:00.000Z",
  "database": { "count": 42 },
  "computePool": {
    "status": "ok",
    "providers": { "total": 3, "healthy": 3, "unhealthy": 0 }
  }
}
```

### Recommended Monitoring

- **Uptime:** Monitor `/health` endpoint
- **Capacity:** Alert when `available < 10` across all providers
- **Provider Health:** Alert on any provider `status: error`
- **Error Rates:** Track spawn failures per provider

---

## Cost Comparison

| Provider | Type | Cost/Hour | Cost/Month | Notes |
|----------|------|-----------|------------|-------|
| Docker | Container | ~$0.01* | ~$7* | Shared server cost |
| Proxmox LXC | Container | ~$0.005* | ~$4* | Self-hosted |
| Proxmox VM | VM | ~$0.01* | ~$7* | Self-hosted |
| Hetzner cx11 | VPS | €0.005 | €3.29 | 1 vCPU, 2GB |
| Hetzner cx21 | VPS | €0.008 | €5.83 | 2 vCPU, 4GB |

*Proxmox/Docker costs are your share of dedicated server cost

---

## Recommended Setup

### Development
```bash
DOCKER_PROVIDER_ENABLED=true
PROXMOX_ENABLED=false
HETZNER_ENABLED=false
```

### Production (Self-Hosted)
```bash
DOCKER_PROVIDER_ENABLED=true
DOCKER_PROVIDER_PRIORITY=5

PROXMOX_ENABLED=true
PROXMOX_PRIORITY=10  # Prefer Proxmox

HETZNER_ENABLED=false
```

### Production (Hybrid)
```bash
DOCKER_PROVIDER_ENABLED=true
DOCKER_PROVIDER_PRIORITY=3  # Fallback

PROXMOX_ENABLED=true
PROXMOX_PRIORITY=10  # Primary

HETZNER_ENABLED=true
HETZNER_PRIORITY=5   # Overflow/burst
```

### Production (Cloud-Only)
```bash
DOCKER_PROVIDER_ENABLED=false

PROXMOX_ENABLED=false

HETZNER_ENABLED=true
HETZNER_PRIORITY=10
```

---

## Migration Guide

### From V1 to V2

1. **Backup database**
   ```bash
   pg_dump $DATABASE_URL > backup.sql
   ```

2. **Update code**
   ```bash
   git pull origin main
   cd control-plane && npm install
   ```

3. **Run migration**
   ```bash
   psql $DATABASE_URL < ../supabase/migrations/20250206000000_add_provider_columns.sql
   ```

4. **Update .env** (add new variables, keep existing)

5. **Restart services**
   ```bash
   npm start
   ```

6. **Verify**
   ```bash
   curl http://localhost:3000/api/compute/providers
   curl http://localhost:3000/api/compute/health
   ```

### Existing Instances

Existing instances will continue to work:
- They default to `provider_id: 'docker-default'`
- Stop/status commands route correctly
- No action needed for running instances

---

## Troubleshooting

### Provider Not Registering

```bash
# Check logs for registration messages
npm start 2>&1 | grep "provider"

# Verify environment variables
env | grep PROXMOX
env | grep HETZNER
```

### Proxmox Connection Failed

```bash
# Test API access
curl -k -H "Authorization: PVEAPIToken=root@pam!spawnclaw=xxxx" \
  https://192.168.1.100:8006/api2/json/nodes

# Check firewall
# Proxmox needs port 8006 open
```

### Hetzner API Error

```bash
# Test API token
curl -H "Authorization: Bearer YOUR_TOKEN" \
  https://api.hetzner.cloud/v1/servers

# Check token permissions (needs Read & Write)
```

### Instance Stuck in Initializing

```bash
# Check provider status
curl http://localhost:3000/api/compute/health

# Check specific instance
curl -H "Authorization: Bearer <wallet>" \
  http://localhost:3000/api/instances/<id>/status
```

---

## Files Reference

### Main Branch

```
control-plane/
├── providers/
│   ├── interface.js      # Abstract provider interface
│   ├── docker.js         # Docker provider
│   ├── compute-pool.js   # Provider registry/scheduler
│   └── index.js          # Module exports
├── index.js              # Updated with compute pool
├── schema.js             # Added provider columns
├── db.js                 # Added provider functions
└── .env.example          # Updated with all options

supabase/migrations/
└── 20250206000000_add_provider_columns.sql
```

### feature/proxmox Branch

```
control-plane/providers/
└── proxmox.js            # Proxmox VE provider
```

### feature/hetzner Branch

```
control-plane/providers/
└── hetzner.js            # Hetzner Cloud provider
```

---

## Future Providers

The architecture supports adding more providers:

- **DigitalOcean** - Similar to Hetzner
- **Vultr** - Multi-region VPS
- **AWS EC2** - Enterprise scaling
- **Google Cloud** - GCE instances
- **Azure** - Azure VMs
- **Linode** - Alternative VPS

To add a new provider:
1. Create `providers/newprovider.js`
2. Extend `ComputeProviderInterface`
3. Implement required methods
4. Add environment variable checks in `index.js`
5. Create feature branch and PR

---

## Support

- **Documentation:** This file + `EXPANSION-PLAN.md`
- **Issues:** https://github.com/your-repo/spawnclaw/issues
- **Provider Docs:**
  - Proxmox: https://pve.proxmox.com/pve-docs/api-viewer/
  - Hetzner: https://docs.hetzner.cloud/

---

## Changelog

### v2.0.1 - Security & Cleanup (Feb 6, 2025)

**Security Fixes:**
- Fixed shell injection vulnerability in spawn-agent
  - Added `sanitizeInput()` for instanceId validation
  - Added `escapeShellArg()` for environment variables
  - Added `isValidInstanceId()` format validation
- Removed real treasury addresses from .env.example files
- Removed real Dynamic.xyz environment ID from frontend/.env.example
- Added comprehensive .gitignore to prevent credential commits

**Code Cleanup:**
- Deprecated init-db.js (SQLite) - now uses PostgreSQL via Drizzle ORM
- Removed obsolete spawnclaw.db SQLite database file
- Fixed duplicate echo statements in docker-runtime/setup.sh
- Updated frontend landing page preview to clearly show "Preview" badge
- Renamed mock instance names in preview to be more realistic

**Configuration:**
- All .env.example files now use placeholder values only
- Added comments explaining required configuration

### v2.0.0 - Multi-Provider Architecture (Feb 6, 2025)

**New Features:**
- ComputeProviderInterface - Abstract base for all providers
- DockerProvider - Default provider wrapping spawn-agent
- ComputePool - Provider registry with scheduling strategies
- Proxmox support (feature/proxmox branch)
- Hetzner Cloud support (feature/hetzner branch)
- Provider health monitoring and failover
- New API endpoints: /api/compute/providers, /api/compute/capacity, /api/compute/health

**Database:**
- Added provider_id, server_ip columns to instances table
- Added compute_providers table
- Added provider_metrics table

---

**Version:** 2.0.1
**Last Updated:** February 6, 2025
**Author:** SpawnClaw Team + Claude
