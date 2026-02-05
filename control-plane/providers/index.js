/**
 * Compute Providers Module
 *
 * Export all providers and utilities for managing compute resources.
 */

export { ComputeProviderInterface } from './interface.js';
export { DockerProvider } from './docker.js';
export { ComputePool, SchedulerStrategy } from './compute-pool.js';

// Factory function to create provider from config
export function createProvider(type, config) {
  switch (type.toLowerCase()) {
    case 'docker':
      const { DockerProvider } = require('./docker.js');
      return new DockerProvider(config);

    // Proxmox provider - import dynamically when available
    case 'proxmox':
      try {
        const { ProxmoxProvider } = require('./proxmox.js');
        return new ProxmoxProvider(config);
      } catch {
        throw new Error('ProxmoxProvider not available. Install from feature/proxmox branch.');
      }

    // Hetzner provider - import dynamically when available
    case 'hetzner':
      try {
        const { HetznerProvider } = require('./hetzner.js');
        return new HetznerProvider(config);
      } catch {
        throw new Error('HetznerProvider not available. Install from feature/hetzner branch.');
      }

    default:
      throw new Error(`Unknown provider type: ${type}`);
  }
}

// Initialize compute pool from environment variables
export function initializeComputePool(env = process.env) {
  const { ComputePool, SchedulerStrategy } = require('./compute-pool.js');
  const { DockerProvider } = require('./docker.js');

  const pool = new ComputePool({
    strategy: env.SCHEDULER_STRATEGY || SchedulerStrategy.PRIORITY_FIRST,
    defaultRegion: env.DEFAULT_REGION || 'default'
  });

  // Register Docker provider (always available)
  if (env.SPAWN_AGENT_URL && env.SPAWN_AGENT_SECRET) {
    const dockerEnabled = env.DOCKER_PROVIDER_ENABLED !== 'false';

    pool.registerProvider('docker-default', new DockerProvider({
      id: 'docker-default',
      name: 'Default Docker Provider',
      url: env.SPAWN_AGENT_URL,
      secret: env.SPAWN_AGENT_SECRET,
      region: env.DOCKER_PROVIDER_REGION || 'default',
      maxInstances: parseInt(env.DOCKER_PROVIDER_MAX_INSTANCES) || 50,
      priority: parseInt(env.DOCKER_PROVIDER_PRIORITY) || 5,
      enabled: dockerEnabled
    }), {
      priority: parseInt(env.DOCKER_PROVIDER_PRIORITY) || 5,
      costPerHour: parseFloat(env.DOCKER_PROVIDER_COST) || 0.01,
      region: env.DOCKER_PROVIDER_REGION || 'default',
      enabled: dockerEnabled
    });
  }

  // Proxmox provider (if configured)
  if (env.PROXMOX_HOST && env.PROXMOX_TOKEN_ID && env.PROXMOX_ENABLED === 'true') {
    try {
      const { ProxmoxProvider } = require('./proxmox.js');

      pool.registerProvider('proxmox-default', new ProxmoxProvider({
        id: 'proxmox-default',
        name: 'Proxmox Provider',
        host: env.PROXMOX_HOST,
        tokenId: env.PROXMOX_TOKEN_ID,
        tokenSecret: env.PROXMOX_TOKEN_SECRET,
        node: env.PROXMOX_NODE || 'pve',
        storage: env.PROXMOX_STORAGE || 'local-lvm',
        templateVmid: parseInt(env.PROXMOX_TEMPLATE_VMID) || 100,
        startVmid: parseInt(env.PROXMOX_START_VMID) || 200,
        maxInstances: parseInt(env.PROXMOX_MAX_INSTANCES) || 100,
        priority: parseInt(env.PROXMOX_PRIORITY) || 10,
        enabled: true
      }), {
        priority: parseInt(env.PROXMOX_PRIORITY) || 10,
        costPerHour: parseFloat(env.PROXMOX_COST) || 0.005,
        region: env.PROXMOX_REGION || 'local'
      });
    } catch (error) {
      console.warn('Proxmox provider not available:', error.message);
    }
  }

  // Hetzner provider (if configured)
  if (env.HETZNER_API_TOKEN && env.HETZNER_ENABLED === 'true') {
    try {
      const { HetznerProvider } = require('./hetzner.js');

      pool.registerProvider('hetzner-default', new HetznerProvider({
        id: 'hetzner-default',
        name: 'Hetzner Cloud Provider',
        apiToken: env.HETZNER_API_TOKEN,
        location: env.HETZNER_LOCATION || 'fsn1',
        serverType: env.HETZNER_SERVER_TYPE || 'cx11',
        sshKeyId: env.HETZNER_SSH_KEY_ID,
        maxInstances: parseInt(env.HETZNER_MAX_INSTANCES) || 100,
        priority: parseInt(env.HETZNER_PRIORITY) || 3,
        enabled: true
      }), {
        priority: parseInt(env.HETZNER_PRIORITY) || 3,
        costPerHour: parseFloat(env.HETZNER_COST) || 0.005,
        region: env.HETZNER_REGION || 'eu-central'
      });
    } catch (error) {
      console.warn('Hetzner provider not available:', error.message);
    }
  }

  return pool;
}
