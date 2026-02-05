/**
 * DockerProvider - Compute provider using Docker via Spawn Agent API
 *
 * This provider communicates with the spawn-agent service to manage
 * Docker containers running OpenClaw instances.
 */
import { ComputeProviderInterface } from './interface.js';

export class DockerProvider extends ComputeProviderInterface {
  constructor(config) {
    super({
      ...config,
      type: 'docker',
      name: config.name || 'Docker Provider'
    });

    this.url = config.url;
    this.secret = config.secret;

    if (!this.url) {
      throw new Error('DockerProvider requires url in config');
    }
    if (!this.secret) {
      throw new Error('DockerProvider requires secret in config');
    }

    // Track instances locally for capacity management
    this.instances = new Map();
  }

  /**
   * Make authenticated API call to Spawn Agent
   */
  async apiCall(method, endpoint, data = null) {
    const url = `${this.url}${endpoint}`;
    const options = {
      method,
      headers: {
        'Authorization': `Bearer ${this.secret}`,
        'Content-Type': 'application/json'
      }
    };

    if (data && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
      options.body = JSON.stringify(data);
    }

    try {
      const response = await fetch(url, options);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Spawn Agent error (${response.status}): ${errorText}`);
      }

      return await response.json();
    } catch (error) {
      if (error.message.includes('Spawn Agent error')) {
        throw error;
      }
      throw new Error(`Failed to connect to Spawn Agent at ${this.url}: ${error.message}`);
    }
  }

  /**
   * Spawn a new Docker container
   */
  async spawn(config) {
    const {
      instanceId,
      tgToken,
      anthropicApiKey,
      openaiApiKey,
      geminiApiKey,
      zaiApiKey,
      aiGatewayApiKey,
      memory = '512m',
      cpus = '1',
      gatewayPort = 18789,
      gatewayBind = '0.0.0.0',
      whatsappPhone,
      installDaemon = 'false'
    } = config;

    if (!instanceId) {
      throw new Error('instanceId is required');
    }

    // Build spawn agent payload
    const payload = {
      instanceId,
      memory,
      cpus,
      gatewayPort,
      gatewayBind,
      installDaemon
    };

    // Add AI provider key (only one should be set)
    if (anthropicApiKey) payload.anthropicApiKey = anthropicApiKey;
    else if (openaiApiKey) payload.openaiApiKey = openaiApiKey;
    else if (geminiApiKey) payload.geminiApiKey = geminiApiKey;
    else if (zaiApiKey) payload.zaiApiKey = zaiApiKey;
    else if (aiGatewayApiKey) payload.aiGatewayApiKey = aiGatewayApiKey;

    // Add channel configuration
    if (tgToken) payload.tgToken = tgToken;
    if (whatsappPhone) payload.whatsappPhone = whatsappPhone;

    const result = await this.apiCall('POST', '/spawn', payload);

    // Track instance locally
    this.instances.set(instanceId, {
      instanceId,
      containerId: result.containerId,
      status: result.status || 'running',
      gatewayEndpoint: result.gatewayEndpoint,
      createdAt: new Date()
    });

    return {
      status: result.status || 'running',
      instanceId,
      containerId: result.containerId,
      gatewayEndpoint: result.gatewayEndpoint || `ws://${gatewayBind}:${gatewayPort}`,
      provider: this.id
    };
  }

  /**
   * Stop and remove a Docker container
   */
  async stop(instanceId) {
    const result = await this.apiCall('POST', '/stop', { instanceId });

    // Remove from local tracking
    this.instances.delete(instanceId);

    return {
      status: 'stopped',
      instanceId
    };
  }

  /**
   * Get instance status
   */
  async status(instanceId) {
    const result = await this.apiCall('GET', `/status/${instanceId}`);

    // Update local tracking
    if (this.instances.has(instanceId)) {
      this.instances.get(instanceId).status = result.status;
    }

    return {
      instanceId,
      status: result.status
    };
  }

  /**
   * List all instances (from local tracking + verify with API)
   */
  async list() {
    // For now, return locally tracked instances
    // In production, you might want to query the spawn-agent for actual list
    return Array.from(this.instances.values());
  }

  /**
   * Health check
   */
  async health() {
    try {
      const result = await this.apiCall('GET', '/health');
      return {
        status: result.status === 'ok' ? 'ok' : 'degraded',
        timestamp: result.timestamp || new Date().toISOString(),
        details: {
          spawnAgent: result.status,
          url: this.url
        }
      };
    } catch (error) {
      return {
        status: 'error',
        timestamp: new Date().toISOString(),
        details: {
          error: error.message,
          url: this.url
        }
      };
    }
  }

  /**
   * Get available capacity
   */
  async capacity() {
    const used = this.instances.size;
    return {
      available: this.maxInstances - used,
      total: this.maxInstances,
      used
    };
  }

  /**
   * Restart an instance (stop + spawn with same config)
   * Note: This loses the original config, so it's better to use
   * the orchestrator which has the full config stored in DB
   */
  async restart(instanceId) {
    const instance = this.instances.get(instanceId);

    if (!instance) {
      throw new Error(`Instance ${instanceId} not found in this provider`);
    }

    // For Docker, we need to stop and the orchestrator will respawn
    // because we don't have the original config here
    await this.stop(instanceId);

    return {
      status: 'stopped_for_restart',
      instanceId,
      message: 'Instance stopped. Orchestrator should respawn with stored config.'
    };
  }

  /**
   * Get container logs
   */
  async logs(instanceId, options = {}) {
    // This would need to be implemented in spawn-agent
    // For now, return a placeholder
    throw new Error('logs() not implemented for Docker provider - add endpoint to spawn-agent');
  }

  /**
   * Execute command in container
   */
  async exec(instanceId, command) {
    // This would need to be implemented in spawn-agent
    throw new Error('exec() not implemented for Docker provider - add endpoint to spawn-agent');
  }

  /**
   * Sync local instance tracking with actual Docker state
   * Call this periodically or on startup
   */
  async syncInstances() {
    const toRemove = [];

    for (const [instanceId, instance] of this.instances) {
      try {
        const result = await this.status(instanceId);
        instance.status = result.status;

        // Mark stopped/error instances for removal
        if (result.status === 'stopped' || result.status === 'exited') {
          toRemove.push(instanceId);
        }
      } catch (error) {
        // Instance doesn't exist anymore
        toRemove.push(instanceId);
      }
    }

    // Clean up non-existent instances
    for (const id of toRemove) {
      this.instances.delete(id);
    }

    return {
      synced: this.instances.size,
      removed: toRemove.length
    };
  }
}

export default DockerProvider;
