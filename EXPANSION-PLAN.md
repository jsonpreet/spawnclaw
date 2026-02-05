# SpawnClaw Expansion Plan: VM/VPS Multi-Provider Architecture

## Executive Summary

This plan outlines how to expand SpawnClaw from a Docker-only architecture to a multi-provider VM/VPS system that is more stable, scalable, and resilient.

---

## Current Architecture (Docker-Only)

```
User Browser
    ↓
Frontend (Next.js)
    ↓ HTTPS
Control Plane API (Backend)
    ↓ HTTPS + Secret
Spawn Agent (Single VPS)
    ↓
Docker Engine (Single Host)
    ↓
Containers (All on same machine)
```

**Limitations:**
- Single point of failure
- All instances share same resources
- No horizontal scaling
- No geographic distribution
- Resource contention between instances

---

## Proposed Architecture: Multi-Provider Compute Pool

```
                    User Browser
                         ↓
                  Frontend (Next.js)
                         ↓
              ┌─────────────────────┐
              │   Control Plane     │
              │  ┌───────────────┐  │
              │  │ Orchestrator  │  │  (NEW)
              │  │   Service     │  │
              │  └───────────────┘  │
              │  ┌───────────────┐  │
              │  │ Compute Pool  │  │  (NEW)
              │  │   Registry    │  │
              │  └───────────────┘  │
              └─────────┬───────────┘
                        │
         ┌──────────────┼──────────────┐
         ↓              ↓              ↓
   ┌──────────┐   ┌──────────┐   ┌──────────┐
   │ Provider │   │ Provider │   │ Provider │
   │    #1    │   │    #2    │   │    #3    │
   │ (Docker) │   │(Proxmox) │   │(VPS API) │
   └────┬─────┘   └────┬─────┘   └────┬─────┘
        │              │              │
   ┌────┴────┐    ┌────┴────┐    ┌────┴────┐
   │Instances│    │Instances│    │Instances│
   └─────────┘    └─────────┘    └─────────┘
```

---

## Three Expansion Options Compared

### Option 1: Multi-VPS with Provider APIs

**Approach:** Use APIs from VPS providers (Hetzner, DigitalOcean, Vultr, Linode)

**Pros:**
- True isolation per instance (separate VMs)
- Easy to add new providers
- Geographic distribution (multi-region)
- No single point of failure
- Pay-per-use scaling

**Cons:**
- Higher cost per instance
- Slower provisioning (VM boot time)
- API rate limits
- Multiple vendor relationships

**Best For:** Production scaling, geographic distribution, premium plans

---

### Option 2: Dedicated Server + Proxmox

**Approach:** Single powerful server with Proxmox hypervisor managing VMs/containers

**Pros:**
- Full control over infrastructure
- Lower cost at scale (own hardware)
- Fast provisioning (local VMs)
- LXC containers for efficiency
- Single management interface

**Cons:**
- Single point of failure (hardware)
- Upfront capital investment
- Requires Proxmox expertise
- Limited geographic distribution

**Best For:** Cost optimization, high-density deployments, single-region

---

### Option 3: Hybrid (Recommended)

**Approach:** Combine Proxmox for base capacity + VPS APIs for overflow/multi-region

```
┌─────────────────────────────────────────────────┐
│              Control Plane                      │
│  ┌────────────────────────────────────────────┐ │
│  │         Compute Pool Orchestrator          │ │
│  │  ┌─────────────┐  ┌─────────────────────┐  │ │
│  │  │  Scheduler  │  │ Provider Adapters   │  │ │
│  │  │  (Pick best │  │ ┌─────────────────┐ │  │ │
│  │  │   provider) │  │ │ ProxmoxAdapter  │ │  │ │
│  │  └─────────────┘  │ │ HetznerAdapter  │ │  │ │
│  │                   │ │ DigitalOceanAPI │ │  │ │
│  │                   │ │ VultrAdapter    │ │  │ │
│  │                   │ │ DockerAdapter   │ │  │ │
│  │                   │ └─────────────────┘ │  │ │
│  │                   └─────────────────────┘  │ │
│  └────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────┘
```

**Pros:**
- Best of both worlds
- Cost-effective base capacity
- Burst to cloud when needed
- Multi-region capability
- Redundancy

**Best For:** Growing platforms, cost optimization with scalability

---

## Detailed Implementation Plan

### Phase 1: Abstract the Compute Layer (Foundation)

**Goal:** Create a unified interface for managing compute resources regardless of provider.

#### 1.1 Compute Provider Interface

Create `control-plane/providers/interface.js`:

```javascript
// Abstract interface all providers must implement
export class ComputeProviderInterface {
  // Spawn a new instance
  async spawn(config) { throw new Error('Not implemented'); }

  // Stop an instance
  async stop(instanceId) { throw new Error('Not implemented'); }

  // Get instance status
  async status(instanceId) { throw new Error('Not implemented'); }

  // List all instances
  async list() { throw new Error('Not implemented'); }

  // Get provider health/capacity
  async health() { throw new Error('Not implemented'); }

  // Get available capacity
  async capacity() { throw new Error('Not implemented'); }
}
```

#### 1.2 Refactor Existing Docker Provider

Convert current Spawn Agent to implement the interface:

```javascript
// control-plane/providers/docker.js
export class DockerProvider extends ComputeProviderInterface {
  constructor(config) {
    super();
    this.url = config.url;        // http://spawn-agent:4000
    this.secret = config.secret;
    this.region = config.region || 'default';
    this.maxInstances = config.maxInstances || 50;
  }

  async spawn(config) {
    const response = await fetch(`${this.url}/spawn`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.secret}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(config)
    });
    return response.json();
  }

  async stop(instanceId) {
    // ... existing implementation
  }

  async capacity() {
    // Get current running containers count
    const instances = await this.list();
    return {
      available: this.maxInstances - instances.length,
      total: this.maxInstances,
      used: instances.length
    };
  }
}
```

#### 1.3 Compute Pool Registry

Create `control-plane/compute-pool.js`:

```javascript
export class ComputePool {
  constructor() {
    this.providers = new Map();  // providerId -> Provider instance
    this.instances = new Map();  // instanceId -> providerId mapping
  }

  // Register a new provider
  registerProvider(id, provider, config) {
    this.providers.set(id, {
      provider,
      config,
      priority: config.priority || 0,
      enabled: true
    });
  }

  // Get best available provider
  async selectProvider(requirements = {}) {
    const available = [];

    for (const [id, entry] of this.providers) {
      if (!entry.enabled) continue;

      const capacity = await entry.provider.capacity();
      if (capacity.available > 0) {
        available.push({
          id,
          provider: entry.provider,
          priority: entry.priority,
          capacity
        });
      }
    }

    // Sort by priority (higher first), then by available capacity
    available.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return b.capacity.available - a.capacity.available;
    });

    return available[0] || null;
  }

  // Spawn instance on best available provider
  async spawn(config) {
    const selected = await this.selectProvider(config.requirements);

    if (!selected) {
      throw new Error('No compute capacity available');
    }

    const result = await selected.provider.spawn(config);
    this.instances.set(result.instanceId, selected.id);

    return {
      ...result,
      providerId: selected.id
    };
  }

  // Stop instance (route to correct provider)
  async stop(instanceId) {
    const providerId = this.instances.get(instanceId);
    const entry = this.providers.get(providerId);

    if (!entry) {
      throw new Error(`Unknown instance: ${instanceId}`);
    }

    const result = await entry.provider.stop(instanceId);
    this.instances.delete(instanceId);

    return result;
  }
}
```

---

### Phase 2: Add Proxmox Provider

**Goal:** Support Proxmox for self-hosted VM/container management.

#### 2.1 Proxmox API Adapter

Create `control-plane/providers/proxmox.js`:

```javascript
import fetch from 'node-fetch';

export class ProxmoxProvider extends ComputeProviderInterface {
  constructor(config) {
    super();
    this.host = config.host;           // https://proxmox.local:8006
    this.tokenId = config.tokenId;     // user@pam!tokenname
    this.tokenSecret = config.tokenSecret;
    this.node = config.node || 'pve';
    this.templateVmid = config.templateVmid;  // Template VM/CT ID
    this.storage = config.storage || 'local-lvm';
    this.nextVmid = config.startVmid || 200;
  }

  async apiCall(method, endpoint, data = null) {
    const url = `${this.host}/api2/json${endpoint}`;
    const options = {
      method,
      headers: {
        'Authorization': `PVEAPIToken=${this.tokenId}=${this.tokenSecret}`,
        'Content-Type': 'application/json'
      },
      rejectUnauthorized: false  // For self-signed certs
    };

    if (data) {
      options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);
    return response.json();
  }

  async spawn(config) {
    const vmid = this.nextVmid++;
    const instanceId = config.instanceId;

    // Option A: Clone from template (Full VM)
    // await this.cloneTemplate(vmid, instanceId);

    // Option B: Create LXC container (Lighter weight)
    await this.createLxcContainer(vmid, instanceId, config);

    // Start the container
    await this.apiCall('POST', `/nodes/${this.node}/lxc/${vmid}/status/start`);

    // Wait for IP assignment
    const ip = await this.waitForIp(vmid);

    // Run setup script via exec
    await this.runSetupScript(vmid, config);

    return {
      status: 'running',
      instanceId,
      containerId: vmid.toString(),
      gatewayEndpoint: `ws://${ip}:18789`
    };
  }

  async createLxcContainer(vmid, instanceId, config) {
    const params = {
      vmid,
      hostname: `spawnclaw-${instanceId.slice(0, 8)}`,
      ostemplate: 'local:vztmpl/debian-12-standard_12.2-1_amd64.tar.zst',
      memory: parseInt(config.memory) || 512,
      cores: parseInt(config.cpus) || 1,
      rootfs: `${this.storage}:8`,
      net0: 'name=eth0,bridge=vmbr0,ip=dhcp',
      unprivileged: 1,
      start: 0,  // Don't start yet
      features: 'nesting=1',  // For Docker-in-LXC if needed
    };

    return this.apiCall('POST', `/nodes/${this.node}/lxc`, params);
  }

  async waitForIp(vmid, timeout = 60000) {
    const start = Date.now();

    while (Date.now() - start < timeout) {
      const status = await this.apiCall('GET', `/nodes/${this.node}/lxc/${vmid}/status/current`);

      if (status.data.network?.net0?.ip) {
        return status.data.network.net0.ip.split('/')[0];
      }

      await new Promise(r => setTimeout(r, 2000));
    }

    throw new Error('Timeout waiting for IP assignment');
  }

  async runSetupScript(vmid, config) {
    // Execute setup commands inside container
    const commands = [
      'apt-get update && apt-get install -y nodejs npm git',
      'npm install -g openclaw@latest',
      `export ANTHROPIC_API_KEY="${config.anthropicApiKey}"`,
      `export TG_BOT_TOKEN="${config.tgToken}"`,
      'openclaw gateway --port 18789 --bind 0.0.0.0 &'
    ];

    for (const cmd of commands) {
      await this.apiCall('POST', `/nodes/${this.node}/lxc/${vmid}/exec`, {
        command: ['bash', '-c', cmd]
      });
    }
  }

  async stop(instanceId) {
    // Find vmid by instanceId (stored in description or tags)
    const vmid = await this.findVmid(instanceId);

    await this.apiCall('POST', `/nodes/${this.node}/lxc/${vmid}/status/stop`);
    await this.apiCall('DELETE', `/nodes/${this.node}/lxc/${vmid}`);

    return { status: 'stopped', instanceId };
  }

  async capacity() {
    const nodeStatus = await this.apiCall('GET', `/nodes/${this.node}/status`);
    const containers = await this.apiCall('GET', `/nodes/${this.node}/lxc`);

    const totalMemory = nodeStatus.data.memory.total;
    const usedMemory = nodeStatus.data.memory.used;
    const availableMemory = totalMemory - usedMemory;

    // Estimate: each instance needs ~512MB
    const instanceMemory = 512 * 1024 * 1024;
    const maxNewInstances = Math.floor(availableMemory / instanceMemory);

    return {
      available: maxNewInstances,
      total: Math.floor(totalMemory / instanceMemory),
      used: containers.data.length
    };
  }
}
```

#### 2.2 Proxmox Environment Configuration

Add to `.env`:

```bash
# Proxmox Configuration
PROXMOX_HOST=https://192.168.1.100:8006
PROXMOX_TOKEN_ID=root@pam!spawnclaw
PROXMOX_TOKEN_SECRET=xxxx-xxxx-xxxx-xxxx
PROXMOX_NODE=pve
PROXMOX_TEMPLATE_VMID=100
PROXMOX_STORAGE=local-lvm
PROXMOX_START_VMID=200
PROXMOX_ENABLED=true
PROXMOX_PRIORITY=10
```

---

### Phase 3: Add VPS Provider APIs

**Goal:** Support dynamic VPS provisioning from cloud providers.

#### 3.1 Hetzner Cloud Provider

Create `control-plane/providers/hetzner.js`:

```javascript
import { HetznerCloud } from 'hcloud-js';

export class HetznerProvider extends ComputeProviderInterface {
  constructor(config) {
    super();
    this.client = new HetznerCloud({ token: config.apiToken });
    this.location = config.location || 'fsn1';
    this.serverType = config.serverType || 'cx11';
    this.sshKeyId = config.sshKeyId;
    this.region = config.region || 'eu-central';
  }

  async spawn(config) {
    const instanceId = config.instanceId;

    // Create server
    const server = await this.client.servers.create({
      name: `spawnclaw-${instanceId.slice(0, 8)}`,
      server_type: this.serverType,
      location: this.location,
      image: 'debian-12',
      ssh_keys: [this.sshKeyId],
      user_data: this.generateCloudInit(config)
    });

    // Wait for server to be running
    await this.waitForStatus(server.id, 'running');

    const ip = server.public_net.ipv4.ip;

    return {
      status: 'initializing',  // Cloud-init still running
      instanceId,
      containerId: server.id.toString(),
      gatewayEndpoint: `ws://${ip}:18789`,
      provider: 'hetzner',
      serverIp: ip
    };
  }

  generateCloudInit(config) {
    return `#cloud-config
packages:
  - docker.io
  - curl

runcmd:
  - systemctl enable docker
  - systemctl start docker
  - docker run -d --name openclaw \\
      --restart unless-stopped \\
      --memory=512m --cpus=1 \\
      -p 18789:18789 \\
      -e ANTHROPIC_API_KEY=${config.anthropicApiKey} \\
      -e TG_BOT_TOKEN=${config.tgToken} \\
      -e GATEWAY_PORT=18789 \\
      -e GATEWAY_BIND=0.0.0.0 \\
      spawnclaw-runtime
`;
  }

  async waitForStatus(serverId, targetStatus, timeout = 300000) {
    const start = Date.now();

    while (Date.now() - start < timeout) {
      const server = await this.client.servers.get(serverId);

      if (server.status === targetStatus) {
        return server;
      }

      await new Promise(r => setTimeout(r, 5000));
    }

    throw new Error(`Server ${serverId} did not reach ${targetStatus}`);
  }

  async stop(instanceId) {
    const servers = await this.client.servers.getAll({
      name: `spawnclaw-${instanceId.slice(0, 8)}`
    });

    if (servers.length === 0) {
      throw new Error(`Server not found: ${instanceId}`);
    }

    await this.client.servers.delete(servers[0].id);

    return { status: 'stopped', instanceId };
  }

  async capacity() {
    // Hetzner has effectively unlimited capacity
    // Check account limits via API
    return {
      available: 100,  // Practical limit
      total: 100,
      used: 0  // Would need to query
    };
  }
}
```

#### 3.2 DigitalOcean Provider

Create `control-plane/providers/digitalocean.js`:

```javascript
import DigitalOcean from 'do-wrapper';

export class DigitalOceanProvider extends ComputeProviderInterface {
  constructor(config) {
    super();
    this.client = new DigitalOcean(config.apiToken);
    this.region = config.region || 'nyc1';
    this.size = config.size || 's-1vcpu-1gb';
    this.sshKeyId = config.sshKeyId;
  }

  async spawn(config) {
    const instanceId = config.instanceId;

    const droplet = await this.client.droplets.create({
      name: `spawnclaw-${instanceId.slice(0, 8)}`,
      region: this.region,
      size: this.size,
      image: 'debian-12-x64',
      ssh_keys: [this.sshKeyId],
      user_data: this.generateCloudInit(config),
      tags: ['spawnclaw', `instance-${instanceId}`]
    });

    // Wait for active status
    const finalDroplet = await this.waitForActive(droplet.id);
    const ip = finalDroplet.networks.v4.find(n => n.type === 'public').ip_address;

    return {
      status: 'initializing',
      instanceId,
      containerId: droplet.id.toString(),
      gatewayEndpoint: `ws://${ip}:18789`,
      provider: 'digitalocean',
      serverIp: ip
    };
  }

  // Similar implementation to Hetzner...
}
```

#### 3.3 Vultr Provider

Create `control-plane/providers/vultr.js`:

```javascript
import Vultr from '@vultr/vultr-node';

export class VultrProvider extends ComputeProviderInterface {
  constructor(config) {
    super();
    this.client = Vultr.initialize({ apiKey: config.apiKey });
    this.region = config.region || 'ewr';  // New Jersey
    this.plan = config.plan || 'vc2-1c-1gb';
  }

  async spawn(config) {
    // Similar implementation
  }
}
```

---

### Phase 4: Orchestrator and Scheduler

**Goal:** Intelligent instance placement and load balancing.

#### 4.1 Enhanced Orchestrator

Create `control-plane/orchestrator.js`:

```javascript
export class Orchestrator {
  constructor(computePool, db) {
    this.pool = computePool;
    this.db = db;
  }

  async createInstance(userId, config) {
    // 1. Check user quota/balance
    const user = await this.db.getUser(userId);
    if (user.balance < 1) {
      throw new Error('Insufficient balance');
    }

    // 2. Determine requirements
    const requirements = this.determineRequirements(config, user);

    // 3. Select best provider
    const provider = await this.pool.selectProvider(requirements);

    if (!provider) {
      // Try to provision new capacity
      await this.provisionCapacity(requirements);
      provider = await this.pool.selectProvider(requirements);
    }

    if (!provider) {
      throw new Error('No compute capacity available');
    }

    // 4. Spawn instance
    const result = await provider.spawn({
      ...config,
      instanceId: crypto.randomUUID()
    });

    // 5. Record in database
    await this.db.createInstance({
      ...result,
      userId,
      providerId: provider.id,
      config
    });

    // 6. Deduct balance
    await this.db.deductBalance(userId, 1);

    return result;
  }

  determineRequirements(config, user) {
    return {
      memory: config.memory || '512m',
      cpu: config.cpus || '1',
      region: config.preferredRegion || 'auto',
      priority: user.packageType === 'premium' ? 'high' : 'normal',
      isolation: user.packageType === 'enterprise' ? 'vm' : 'container'
    };
  }

  async provisionCapacity(requirements) {
    // Auto-provision new VPS if using cloud providers
    // This is for burst capacity
    console.log('Provisioning additional capacity...');
  }
}
```

#### 4.2 Scheduler Strategies

```javascript
// control-plane/scheduler.js

export const SchedulerStrategies = {
  // Use cheapest available provider
  COST_OPTIMIZED: (providers) => {
    return providers.sort((a, b) => a.costPerHour - b.costPerHour)[0];
  },

  // Use provider with most capacity
  CAPACITY_BALANCED: (providers) => {
    return providers.sort((a, b) =>
      b.capacity.available - a.capacity.available
    )[0];
  },

  // Use fastest provider (lowest latency)
  PERFORMANCE_FIRST: (providers) => {
    return providers.sort((a, b) => a.avgStartupTime - b.avgStartupTime)[0];
  },

  // Geographic preference
  REGION_PREFERRED: (providers, preferredRegion) => {
    const inRegion = providers.filter(p => p.region === preferredRegion);
    return inRegion[0] || providers[0];
  },

  // Round robin
  ROUND_ROBIN: (providers, lastUsedIndex) => {
    return providers[(lastUsedIndex + 1) % providers.length];
  }
};
```

---

### Phase 5: Database Schema Updates

#### 5.1 New Tables

```sql
-- Compute providers registry
CREATE TABLE compute_providers (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,  -- 'docker', 'proxmox', 'hetzner', 'digitalocean', 'vultr'
  name TEXT NOT NULL,
  config JSONB NOT NULL,  -- Provider-specific config
  region TEXT,
  priority INTEGER DEFAULT 0,
  enabled BOOLEAN DEFAULT true,
  max_instances INTEGER,
  cost_per_hour NUMERIC,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Track which provider hosts each instance
ALTER TABLE instances ADD COLUMN provider_id TEXT REFERENCES compute_providers(id);
ALTER TABLE instances ADD COLUMN server_ip TEXT;
ALTER TABLE instances ADD COLUMN provider_instance_id TEXT;

-- Provider metrics for scheduling decisions
CREATE TABLE provider_metrics (
  id TEXT PRIMARY KEY,
  provider_id TEXT REFERENCES compute_providers(id),
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  active_instances INTEGER,
  cpu_usage NUMERIC,
  memory_usage NUMERIC,
  avg_startup_time INTEGER,  -- milliseconds
  error_rate NUMERIC
);

-- Instance placement history for analytics
CREATE TABLE instance_placements (
  id TEXT PRIMARY KEY,
  instance_id TEXT REFERENCES instances(id),
  provider_id TEXT REFERENCES compute_providers(id),
  placement_reason TEXT,
  started_at TIMESTAMP,
  ended_at TIMESTAMP,
  migration_from TEXT  -- If migrated from another provider
);
```

---

### Phase 6: Health Monitoring and Auto-Healing

#### 6.1 Health Monitor Service

Create `control-plane/health-monitor.js`:

```javascript
export class HealthMonitor {
  constructor(orchestrator, interval = 30000) {
    this.orchestrator = orchestrator;
    this.interval = interval;
  }

  start() {
    this.timer = setInterval(() => this.checkHealth(), this.interval);
    console.log('Health monitor started');
  }

  async checkHealth() {
    const instances = await this.orchestrator.db.getActiveInstances();

    for (const instance of instances) {
      try {
        const healthy = await this.checkInstance(instance);

        if (!healthy) {
          console.log(`Instance ${instance.id} unhealthy, attempting recovery`);
          await this.recoverInstance(instance);
        }
      } catch (error) {
        console.error(`Health check failed for ${instance.id}:`, error.message);
      }
    }
  }

  async checkInstance(instance) {
    try {
      const response = await fetch(`http://${instance.server_ip}:18789/health`, {
        timeout: 5000
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async recoverInstance(instance) {
    // Try restart first
    const provider = this.orchestrator.pool.providers.get(instance.provider_id);

    try {
      await provider.restart(instance.provider_instance_id);
      console.log(`Instance ${instance.id} restarted`);
    } catch (error) {
      // If restart fails, migrate to new provider
      console.log(`Restart failed, migrating instance ${instance.id}`);
      await this.migrateInstance(instance);
    }
  }

  async migrateInstance(instance) {
    // Create new instance on different provider
    const config = await this.orchestrator.db.getInstanceConfig(instance.id);

    // Exclude current provider
    const newResult = await this.orchestrator.createInstance(
      instance.user_id,
      { ...config, excludeProvider: instance.provider_id }
    );

    // Update DNS/records to point to new instance
    // Mark old instance for cleanup
    await this.orchestrator.db.updateInstance(instance.id, {
      status: 'migrated',
      migratedTo: newResult.instanceId
    });

    console.log(`Instance ${instance.id} migrated to ${newResult.instanceId}`);
  }
}
```

---

## Recommended Implementation Order

### Week 1-2: Foundation
1. Create abstract ComputeProviderInterface
2. Refactor existing Docker/Spawn Agent as DockerProvider
3. Create ComputePool registry
4. Update Control Plane to use ComputePool
5. Test with existing Docker setup

### Week 3-4: Proxmox Integration
1. Set up Proxmox server (if using dedicated hardware)
2. Create ProxmoxProvider implementation
3. Create container templates
4. Test LXC container provisioning
5. Add Proxmox to ComputePool

### Week 5-6: Cloud Provider Integration
1. Implement HetznerProvider
2. Implement DigitalOceanProvider
3. Create cloud-init templates
4. Test dynamic VPS provisioning
5. Add providers to ComputePool

### Week 7-8: Orchestration and Monitoring
1. Implement Orchestrator with scheduling
2. Add health monitoring
3. Implement auto-recovery
4. Add metrics collection
5. Create admin dashboard for provider management

---

## Configuration Example

Final `.env` example with all providers:

```bash
# Database
DATABASE_URL=postgres://user:pass@localhost:5432/spawnclaw

# Default Docker Provider (existing)
DOCKER_PROVIDER_URL=http://localhost:4000
DOCKER_PROVIDER_SECRET=secret123
DOCKER_PROVIDER_ENABLED=true
DOCKER_PROVIDER_PRIORITY=5

# Proxmox Provider
PROXMOX_HOST=https://192.168.1.100:8006
PROXMOX_TOKEN_ID=root@pam!spawnclaw
PROXMOX_TOKEN_SECRET=xxxx-xxxx-xxxx
PROXMOX_NODE=pve
PROXMOX_ENABLED=true
PROXMOX_PRIORITY=10

# Hetzner Cloud
HETZNER_API_TOKEN=xxxx
HETZNER_LOCATION=fsn1
HETZNER_SERVER_TYPE=cx11
HETZNER_ENABLED=true
HETZNER_PRIORITY=3

# DigitalOcean
DO_API_TOKEN=xxxx
DO_REGION=nyc1
DO_SIZE=s-1vcpu-1gb
DO_ENABLED=true
DO_PRIORITY=3

# Vultr
VULTR_API_KEY=xxxx
VULTR_REGION=ewr
VULTR_PLAN=vc2-1c-1gb
VULTR_ENABLED=false
VULTR_PRIORITY=2

# Scheduler Settings
SCHEDULER_STRATEGY=COST_OPTIMIZED
HEALTH_CHECK_INTERVAL=30000
AUTO_RECOVERY_ENABLED=true
```

---

## Cost Comparison

| Provider | Type | Cost/Hour | Cost/Month | Startup Time | Best For |
|----------|------|-----------|------------|--------------|----------|
| Docker (existing) | Container | $0.01* | $7* | <10s | Dev, testing |
| Proxmox LXC | Container | $0.005* | $4* | 30-60s | Base capacity |
| Proxmox VM | Full VM | $0.01* | $7* | 60-120s | Isolation |
| Hetzner CX11 | VPS | $0.005 | $3.29 | 30-60s | EU users |
| DO Basic | VPS | $0.007 | $4 | 30-60s | US users |
| Vultr VC2 | VPS | $0.007 | $5 | 30-60s | Multi-region |

*Proxmox/Docker costs are compute share of dedicated server

---

## Recommendation

For SpawnClaw, I recommend **Option 3: Hybrid Architecture**:

1. **Primary:** Proxmox on dedicated server for base capacity
   - Lower cost per instance
   - Fast provisioning
   - Full control

2. **Overflow:** Hetzner/DigitalOcean for burst capacity
   - Pay-per-use scaling
   - Geographic distribution
   - No upfront commitment

3. **Keep existing:** Docker Spawn Agent as fallback/dev environment
   - Zero migration risk
   - Familiar tooling
   - Quick iteration

This gives you cost optimization + scalability + resilience.

---

## Next Steps

1. **Approve this plan** - Let me know which option(s) you want to implement
2. **Set up test environment** - Proxmox or cloud provider account
3. **Start Phase 1** - Abstract the compute layer
4. **Incremental rollout** - Add providers one at a time

Would you like me to start implementing Phase 1 (abstracting the compute layer)?
