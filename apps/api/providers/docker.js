/**
 * DockerProvider - Compute provider using Docker via Spawn Agent API
 *
 * This provider communicates with the spawn-agent service to manage
 * Docker containers running OpenClaw instances.
 */
import { ComputeProviderInterface } from "./interface.js";

export class DockerProvider extends ComputeProviderInterface {
  constructor(config) {
    super({
      ...config,
      type: "docker",
      name: config.name || "Docker Provider",
    });

    this.url = config.url;
    this.secret = config.secret;

    if (!this.url) {
      throw new Error("DockerProvider requires url in config");
    }
    if (!this.secret) {
      throw new Error("DockerProvider requires secret in config");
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
        Authorization: `Bearer ${this.secret}`,
        "Content-Type": "application/json",
      },
    };

    if (data && (method === "POST" || method === "PUT" || method === "PATCH")) {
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
      if (error.message.includes("Spawn Agent error")) {
        throw error;
      }
      throw new Error(
        `Failed to connect to Spawn Agent at ${this.url}: ${error.message}`,
      );
    }
  }

  /**
   * Spawn a new Docker container
   */
  async spawn(config) {
    const {
      instanceId,
      tgToken,
      openrouterApiKeys, // Comma-separated keys for rotation
      openrouterApiKey, // Single key fallback
      model = "openrouter/auto", // AI model selection
      memory = "1g",
      cpus = "1",
      whatsappPhone,
      installDaemon = "false",
      gatewayToken,
      telegramAllowAll,
    } = config;

    if (!instanceId) {
      throw new Error("instanceId is required");
    }

    // Build spawn agent payload
    // Port is allocated by spawn-agent automatically
    const payload = {
      instanceId,
      memory,
      cpus,
      installDaemon,
      model,
    };

    // Add OpenRouter API key(s)
    if (openrouterApiKeys) {
      payload.openrouterApiKeys = openrouterApiKeys;
    } else if (openrouterApiKey) {
      payload.openrouterApiKey = openrouterApiKey;
    }

    // Add channel configuration
    if (tgToken) payload.tgToken = tgToken;
    if (whatsappPhone) payload.whatsappPhone = whatsappPhone;
    if (gatewayToken) payload.gatewayToken = gatewayToken;
    if (telegramAllowAll) payload.telegramAllowAll = telegramAllowAll;

    const result = await this.apiCall("POST", "/spawn", payload);

    // Track instance locally
    this.instances.set(instanceId, {
      instanceId,
      containerId: result.containerId,
      status: result.status || "running",
      gatewayEndpoint: result.gatewayEndpoint,
      createdAt: new Date(),
    });

    return {
      status: result.status || "running",
      instanceId,
      containerId: result.containerId,
      gatewayEndpoint:
        result.gatewayEndpoint || `ws://${gatewayBind}:${gatewayPort}`,
      provider: this.id,
    };
  }

  /**
   * Stop and remove a Docker container
   */
  async stop(instanceId) {
    const result = await this.apiCall("POST", "/stop", { instanceId });

    // Remove from local tracking
    this.instances.delete(instanceId);

    return {
      status: "stopped",
      instanceId,
    };
  }

  /**
   * Get instance status
   */
  async status(instanceId) {
    const result = await this.apiCall("GET", `/status/${instanceId}`);

    // Update local tracking
    if (this.instances.has(instanceId)) {
      this.instances.get(instanceId).status = result.status;
    }

    return {
      instanceId,
      status: result.status,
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
      const result = await this.apiCall("GET", "/health");
      return {
        status: result.status === "ok" ? "ok" : "degraded",
        timestamp: result.timestamp || new Date().toISOString(),
        details: {
          spawnAgent: result.status,
          url: this.url,
        },
      };
    } catch (error) {
      return {
        status: "error",
        timestamp: new Date().toISOString(),
        details: {
          error: error.message,
          url: this.url,
        },
      };
    }
  }

  /**
   * Ping/check if instance container is running
   */
  async ping(instanceId) {
    try {
      const result = await this.apiCall("GET", `/status/${instanceId}`);
      return {
        alive: result.status === "running",
        status: result.status || "unknown",
        containerId: result.containerId,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        alive: false,
        status: "error",
        error: error.message,
        timestamp: new Date().toISOString(),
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
      used,
    };
  }

  /**
   * Restart an instance using spawn-agent's native restart endpoint
   */
  async restart(instanceId, model = null) {
    const payload = { instanceId };
    if (model) {
      payload.model = model;
    }
    const result = await this.apiCall(
      "POST",
      `/restart-instance/${instanceId}`,
      payload,
    );
    return result;
  }

  /**
   * Get container logs
   */
  async logs(instanceId) {
    const result = await this.apiCall("GET", `/logs/${instanceId}`);
    return result;
  }

  /**
   * Execute command in container
   */
  async exec(instanceId, command) {
    const result = await this.apiCall("POST", `/exec/${instanceId}`, {
      command,
    });
    return result;
  }

  /**
   * Restart OpenClaw inside container (not the container itself)
   */
  async restartOpenclaw(instanceId) {
    return this.exec(instanceId, "openclaw restart");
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
        if (result.status === "stopped" || result.status === "exited") {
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
      removed: toRemove.length,
    };
  }

  /**
   * Get analytics summary for all instances
   */
  async getAnalyticsSummary() {
    return this.apiCall("GET", "/analytics/summary/all");
  }

  /**
   * Get analytics for a specific instance
   */
  async getInstanceAnalytics(instanceId) {
    return this.apiCall("GET", `/analytics/${instanceId}`);
  }

  /**
   * Get Telegram pairing requests
   */
  async getTelegramPairingRequests(instanceId) {
    return this.apiCall("GET", `/pairing/telegram/${instanceId}`);
  }

  /**
   * Approve Telegram pairing request
   */
  async approveTelegramPairing(instanceId, code, notify) {
    return this.apiCall("POST", `/pairing/telegram/${instanceId}/approve`, {
      code,
      notify,
    });
  }

  /**
   * Generate WhatsApp QR code
   */
  async generateWhatsAppQR(instanceId, force) {
    return this.apiCall("POST", `/whatsapp/qr/${instanceId}`, { force });
  }

  /**
   * Get WhatsApp connection status
   */
  async getWhatsAppStatus(instanceId) {
    return this.apiCall("GET", `/whatsapp/status/${instanceId}`);
  }

  /**
   * List workspace files
   */
  async listWorkspaceFiles(instanceId, subPath = ".") {
    return this.apiCall(
      "GET",
      `/workspace/${instanceId}/files?path=${encodeURIComponent(subPath)}`,
    );
  }

  /**
   * Read a workspace file
   */
  async readWorkspaceFile(instanceId, filePath) {
    return this.apiCall(
      "GET",
      `/workspace/${instanceId}/file?path=${encodeURIComponent(filePath)}`,
    );
  }

  /**
   * Write a workspace file
   */
  async writeWorkspaceFile(instanceId, filePath, content) {
    return this.apiCall("POST", `/workspace/${instanceId}/file`, {
      path: filePath,
      content,
    });
  }

  /**
   * Delete a workspace file
   */
  async deleteWorkspaceFile(instanceId, filePath) {
    return this.apiCall(
      "DELETE",
      `/workspace/${instanceId}/file?path=${encodeURIComponent(filePath)}`,
    );
  }

  /**
   * Clean reinstall with optional container cleanup
   */
  async cleanReinstall(stopContainers = false) {
    return this.apiCall("POST", "/reinstall/clean", { stopContainers });
  }

  /**
   * Prune containers and Docker resources
   */
  async purge(options = {}) {
    const {
      removeContainers = true,
      removeImages = false,
      pruneVolumes = false,
      force = false,
    } = options;
    return this.apiCall("POST", "/admin/purge", {
      removeContainers,
      removeImages,
      pruneVolumes,
      force,
    });
  }

  /**
   * Read config file from container
   */
  async readConfigFile(instanceId, filePath = ".openclaw/openclaw.json") {
    return this.apiCall(
      "GET",
      `/config/${instanceId}/read?path=${encodeURIComponent(filePath)}`,
    );
  }

  /**
   * Write config file to container
   */
  async writeConfigFile(instanceId, filePath, content) {
    return this.apiCall("POST", `/config/${instanceId}/write`, {
      path: filePath,
      content,
    });
  }

  /**
   * List directory contents in ~/.openclaw
   */
  async listConfigDirectory(instanceId, subPath = ".openclaw") {
    return this.apiCall(
      "GET",
      `/config/${instanceId}/list?path=${encodeURIComponent(subPath)}`,
    );
  }

  /**
   * Get file info (size, created, modified)
   */
  async getFileInfo(instanceId, filePath) {
    return this.apiCall(
      "GET",
      `/config/${instanceId}/info?path=${encodeURIComponent(filePath)}`,
    );
  }

  /**
   * Change AI model for an instance
   */
  async changeModel(instanceId, model) {
    return this.apiCall("POST", `/instances/${instanceId}/model`, {
      model,
    });
  }

  /**
   * Get Telegram configuration
   */
  async getTelegramConfig(instanceId) {
    return this.apiCall("GET", `/instances/${instanceId}/telegram/config`);
  }

  /**
   * Reconfigure Telegram bot
   */
  async reconfigureTelegram(instanceId, config) {
    return this.apiCall(
      "POST",
      `/instances/${instanceId}/telegram/reconfigure`,
      config,
    );
  }

  /**
   * Generate WhatsApp QR code
   */
  async generateWhatsAppQR(instanceId, force = false) {
    return this.apiCall("POST", `/instances/${instanceId}/whatsapp/qr`, {
      force,
    });
  }

  /**
   * Get WhatsApp connection status
   */
  async getWhatsAppStatus(instanceId) {
    return this.apiCall("GET", `/instances/${instanceId}/whatsapp/status`);
  }

  /**
   * Get all skills for an instance
   */
  async getSkills(instanceId) {
    return this.apiCall("GET", `/instances/${instanceId}/skills`);
  }

  /**
   * Toggle a skill enabled/disabled
   */
  async toggleSkill(instanceId, skillName, enabled) {
    return this.apiCall("POST", `/instances/${instanceId}/skills/toggle`, {
      skillName,
      enabled,
    });
  }
}

export default DockerProvider;
