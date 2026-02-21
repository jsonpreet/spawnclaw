/**
 * ComputePool - Registry and orchestrator for compute providers
 *
 * Manages multiple compute providers and handles intelligent
 * instance placement, load balancing, and failover.
 */

/**
 * Scheduling strategies
 */
export const SchedulerStrategy = {
  // Use provider with highest priority first
  PRIORITY_FIRST: "priority_first",

  // Use provider with most available capacity
  CAPACITY_BALANCED: "capacity_balanced",

  // Use cheapest provider
  COST_OPTIMIZED: "cost_optimized",

  // Round robin across providers
  ROUND_ROBIN: "round_robin",

  // Random selection
  RANDOM: "random",

  // Use specific region preference
  REGION_PREFERRED: "region_preferred",
};

export class ComputePool {
  constructor(options = {}) {
    this.providers = new Map(); // providerId -> { provider, config }
    this.instanceProviderMap = new Map(); // instanceId -> providerId
    this.strategy = options.strategy || SchedulerStrategy.PRIORITY_FIRST;
    this.roundRobinIndex = 0;
    this.defaultRegion = options.defaultRegion || "default";
  }

  /**
   * Register a compute provider
   * @param {string} id - Unique provider ID
   * @param {ComputeProviderInterface} provider - Provider instance
   * @param {Object} config - Additional configuration
   */
  registerProvider(id, provider, config = {}) {
    if (this.providers.has(id)) {
      throw new Error(`Provider ${id} is already registered`);
    }

    this.providers.set(id, {
      provider,
      config: {
        priority: config.priority || provider.priority || 0,
        costPerHour: config.costPerHour || 0,
        region: config.region || provider.region || "default",
        enabled: config.enabled !== false && provider.enabled !== false,
        tags: config.tags || [],
      },
    });

    console.log(
      `Registered provider: ${id} (${provider.type}) [priority: ${config.priority || 0}]`,
    );
    return this;
  }

  /**
   * Unregister a provider
   */
  unregisterProvider(id) {
    this.providers.delete(id);
    console.log(`Unregistered provider: ${id}`);
    return this;
  }

  /**
   * Enable/disable a provider
   */
  setProviderEnabled(id, enabled) {
    const entry = this.providers.get(id);
    if (entry) {
      entry.config.enabled = enabled;
      entry.provider.enabled = enabled;
    }
    return this;
  }

  /**
   * Get all registered providers
   */
  getProviders() {
    return Array.from(this.providers.entries()).map(([id, entry]) => ({
      id,
      ...entry.provider.getInfo(),
      ...entry.config,
    }));
  }

  /**
   * Get a specific provider
   */
  getProvider(id) {
    return this.providers.get(id)?.provider;
  }

  /**
   * Select the best available provider based on strategy
   * @param {Object} requirements - Instance requirements
   * @returns {Promise<{id: string, provider: ComputeProviderInterface} | null>}
   */
  async selectProvider(requirements = {}) {
    const availableProviders = [];

    for (const [id, entry] of this.providers) {
      // Skip disabled providers
      if (!entry.config.enabled) continue;

      // Skip excluded providers
      if (requirements.excludeProvider && requirements.excludeProvider === id)
        continue;

      // Check region preference
      if (requirements.region && entry.config.region !== requirements.region)
        continue;

      try {
        const capacity = await entry.provider.capacity();

        if (capacity.available > 0) {
          availableProviders.push({
            id,
            provider: entry.provider,
            config: entry.config,
            capacity,
          });
        }
      } catch (error) {
        console.warn(`Provider ${id} capacity check failed:`, error.message);
      }
    }

    if (availableProviders.length === 0) {
      return null;
    }

    // Apply scheduling strategy
    return this.applyStrategy(availableProviders, requirements);
  }

  /**
   * Apply scheduling strategy to select provider
   */
  applyStrategy(providers, requirements) {
    const strategy = requirements.strategy || this.strategy;

    switch (strategy) {
      case SchedulerStrategy.PRIORITY_FIRST:
        // Sort by priority (descending), then by available capacity
        providers.sort((a, b) => {
          if (b.config.priority !== a.config.priority) {
            return b.config.priority - a.config.priority;
          }
          return b.capacity.available - a.capacity.available;
        });
        return providers[0];

      case SchedulerStrategy.CAPACITY_BALANCED:
        // Use provider with most available capacity
        providers.sort((a, b) => b.capacity.available - a.capacity.available);
        return providers[0];

      case SchedulerStrategy.COST_OPTIMIZED:
        // Use cheapest provider
        providers.sort((a, b) => a.config.costPerHour - b.config.costPerHour);
        return providers[0];

      case SchedulerStrategy.ROUND_ROBIN:
        // Round robin across providers
        const selected = providers[this.roundRobinIndex % providers.length];
        this.roundRobinIndex++;
        return selected;

      case SchedulerStrategy.RANDOM:
        // Random selection
        return providers[Math.floor(Math.random() * providers.length)];

      case SchedulerStrategy.REGION_PREFERRED:
        // Prefer region, fall back to any
        const preferredRegion =
          requirements.preferredRegion || this.defaultRegion;
        const inRegion = providers.filter(
          (p) => p.config.region === preferredRegion,
        );
        if (inRegion.length > 0) {
          inRegion.sort((a, b) => b.config.priority - a.config.priority);
          return inRegion[0];
        }
        providers.sort((a, b) => b.config.priority - a.config.priority);
        return providers[0];

      default:
        return providers[0];
    }
  }

  /**
   * Spawn instance on best available provider
   * @param {Object} config - Instance configuration
   * @returns {Promise<SpawnResult>}
   */
  async spawn(config) {
    const selected = await this.selectProvider(config.requirements);

    if (!selected) {
      throw new Error("No compute capacity available across all providers");
    }

    try {
      const result = await selected.provider.spawn(config);

      // Track which provider owns this instance
      this.instanceProviderMap.set(result.instanceId, selected.id);

      return {
        ...result,
        providerId: selected.id,
        providerType: selected.provider.type,
      };
    } catch (error) {
      console.error(`Spawn failed on provider ${selected.id}:`, error.message);

      // Try next available provider
      const alternativeProviders = await this.selectProvider({
        ...config.requirements,
        excludeProvider: selected.id,
      });

      if (alternativeProviders) {
        console.log(
          `Retrying on alternative provider: ${alternativeProviders.id}`,
        );
        const result = await alternativeProviders.provider.spawn(config);
        this.instanceProviderMap.set(
          result.instanceId,
          alternativeProviders.id,
        );

        return {
          ...result,
          providerId: alternativeProviders.id,
          providerType: alternativeProviders.provider.type,
          failedProvider: selected.id,
        };
      }

      throw error;
    }
  }

  /**
   * Stop instance (routes to correct provider)
   */
  async stop(instanceId) {
    const providerId = this.instanceProviderMap.get(instanceId);

    if (!providerId) {
      throw new Error(
        `Unknown instance: ${instanceId} - not tracked by any provider`,
      );
    }

    const entry = this.providers.get(providerId);

    if (!entry) {
      throw new Error(`Provider ${providerId} not found`);
    }

    const result = await entry.provider.stop(instanceId);
    this.instanceProviderMap.delete(instanceId);

    return {
      ...result,
      providerId,
    };
  }

  /**
   * Restart instance (routes to correct provider)
   */
  async restart(instanceId) {
    const providerId = this.instanceProviderMap.get(instanceId);

    if (!providerId) {
      // Try to find it
      await this.status(instanceId);
    }

    const currentProviderId = this.instanceProviderMap.get(instanceId);
    const entry = this.providers.get(currentProviderId);

    if (!entry) {
      throw new Error(`Provider ${currentProviderId} not found`);
    }

    if (typeof entry.provider.restart !== "function") {
      throw new Error(`Provider ${currentProviderId} does not support restart`);
    }

    // Get instance from DB to check for saved model
    const { getInstanceById } = await import("../db.js");
    const instance = await getInstanceById(instanceId);
    const selectedModels = instance?.selected_models
      ? JSON.parse(instance.selected_models)
      : [];
    const model = selectedModels.length > 0 ? selectedModels[0] : null;

    const result = await entry.provider.restart(instanceId, model);

    return {
      ...result,
      providerId: currentProviderId,
    };
  }

  /**
   * Get instance status (routes to correct provider)
   */
  async status(instanceId) {
    const providerId = this.instanceProviderMap.get(instanceId);

    if (!providerId) {
      // Try to find it across all providers
      for (const [id, entry] of this.providers) {
        try {
          const result = await entry.provider.status(instanceId);
          this.instanceProviderMap.set(instanceId, id);
          return {
            ...result,
            providerId: id,
          };
        } catch {
          // Not on this provider, continue
        }
      }
      throw new Error(`Instance ${instanceId} not found on any provider`);
    }

    const entry = this.providers.get(providerId);

    if (!entry) {
      throw new Error(`Provider ${providerId} not found`);
    }

    const result = await entry.provider.status(instanceId);

    return {
      ...result,
      providerId,
    };
  }

  /**
   * Get overall pool health
   */
  async health() {
    const providerHealth = {};
    let healthyCount = 0;
    let totalCount = 0;

    for (const [id, entry] of this.providers) {
      if (!entry.config.enabled) continue;
      totalCount++;

      try {
        const health = await entry.provider.health();
        providerHealth[id] = health;
        if (health.status === "ok") healthyCount++;
      } catch (error) {
        providerHealth[id] = {
          status: "error",
          error: error.message,
        };
      }
    }

    let overallStatus = "ok";
    if (healthyCount === 0) overallStatus = "error";
    else if (healthyCount < totalCount) overallStatus = "degraded";

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      providers: providerHealth,
      summary: {
        total: totalCount,
        healthy: healthyCount,
        unhealthy: totalCount - healthyCount,
      },
    };
  }

  /**
   * Get overall pool capacity
   */
  async capacity() {
    let totalAvailable = 0;
    let totalCapacity = 0;
    let totalUsed = 0;

    const providerCapacity = {};

    for (const [id, entry] of this.providers) {
      if (!entry.config.enabled) continue;

      try {
        const capacity = await entry.provider.capacity();
        providerCapacity[id] = capacity;
        totalAvailable += capacity.available;
        totalCapacity += capacity.total;
        totalUsed += capacity.used;
      } catch (error) {
        console.warn(`Capacity check failed for ${id}:`, error.message);
      }
    }

    return {
      available: totalAvailable,
      total: totalCapacity,
      used: totalUsed,
      providers: providerCapacity,
    };
  }

  /**
   * Track an existing instance (e.g., loaded from database)
   */
  trackInstance(instanceId, providerId) {
    this.instanceProviderMap.set(instanceId, providerId);
  }

  /**
   * Get provider for an instance
   */
  getProviderForInstance(instanceId) {
    return this.instanceProviderMap.get(instanceId);
  }

  /**
   * Sync all provider instance tracking
   */
  async syncAll() {
    const results = {};

    for (const [id, entry] of this.providers) {
      if (!entry.config.enabled) continue;

      try {
        if (typeof entry.provider.syncInstances === "function") {
          results[id] = await entry.provider.syncInstances();
        }
      } catch (error) {
        results[id] = { error: error.message };
      }
    }

    return results;
  }
}

export default ComputePool;
