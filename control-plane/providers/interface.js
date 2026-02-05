/**
 * ComputeProviderInterface - Abstract interface for compute providers
 *
 * All compute providers (Docker, Proxmox, Hetzner, DigitalOcean, etc.)
 * must implement this interface to work with the ComputePool.
 */
export class ComputeProviderInterface {
  constructor(config) {
    if (new.target === ComputeProviderInterface) {
      throw new Error('ComputeProviderInterface is abstract and cannot be instantiated directly');
    }
    this.config = config;
    this.id = config.id || 'unknown';
    this.name = config.name || 'Unknown Provider';
    this.type = config.type || 'unknown';
    this.region = config.region || 'default';
    this.priority = config.priority || 0;
    this.enabled = config.enabled !== false;
    this.maxInstances = config.maxInstances || 100;
  }

  /**
   * Spawn a new instance
   * @param {Object} config - Instance configuration
   * @param {string} config.instanceId - Unique instance ID
   * @param {string} config.tgToken - Telegram bot token (optional)
   * @param {string} config.anthropicApiKey - Anthropic API key (optional)
   * @param {string} config.openaiApiKey - OpenAI API key (optional)
   * @param {string} config.memory - Memory limit (e.g., '512m')
   * @param {string} config.cpus - CPU limit (e.g., '1')
   * @param {number} config.gatewayPort - Gateway port (default: 18789)
   * @returns {Promise<SpawnResult>}
   */
  async spawn(config) {
    throw new Error('spawn() must be implemented by subclass');
  }

  /**
   * Stop and remove an instance
   * @param {string} instanceId - Instance ID to stop
   * @returns {Promise<StopResult>}
   */
  async stop(instanceId) {
    throw new Error('stop() must be implemented by subclass');
  }

  /**
   * Get instance status
   * @param {string} instanceId - Instance ID
   * @returns {Promise<StatusResult>}
   */
  async status(instanceId) {
    throw new Error('status() must be implemented by subclass');
  }

  /**
   * List all instances managed by this provider
   * @returns {Promise<Array<InstanceInfo>>}
   */
  async list() {
    throw new Error('list() must be implemented by subclass');
  }

  /**
   * Get provider health status
   * @returns {Promise<HealthResult>}
   */
  async health() {
    throw new Error('health() must be implemented by subclass');
  }

  /**
   * Get available capacity
   * @returns {Promise<CapacityResult>}
   */
  async capacity() {
    throw new Error('capacity() must be implemented by subclass');
  }

  /**
   * Restart an instance
   * @param {string} instanceId - Instance ID
   * @returns {Promise<RestartResult>}
   */
  async restart(instanceId) {
    // Default implementation: stop + spawn
    // Subclasses can override for native restart support
    throw new Error('restart() must be implemented by subclass');
  }

  /**
   * Get instance logs
   * @param {string} instanceId - Instance ID
   * @param {Object} options - Log options (tail, since, etc.)
   * @returns {Promise<string>}
   */
  async logs(instanceId, options = {}) {
    throw new Error('logs() must be implemented by subclass');
  }

  /**
   * Execute command in instance
   * @param {string} instanceId - Instance ID
   * @param {string} command - Command to execute
   * @returns {Promise<ExecResult>}
   */
  async exec(instanceId, command) {
    throw new Error('exec() must be implemented by subclass');
  }

  /**
   * Get provider info
   * @returns {Object}
   */
  getInfo() {
    return {
      id: this.id,
      name: this.name,
      type: this.type,
      region: this.region,
      priority: this.priority,
      enabled: this.enabled,
      maxInstances: this.maxInstances
    };
  }
}

/**
 * @typedef {Object} SpawnResult
 * @property {string} status - Instance status ('running', 'initializing', 'pending')
 * @property {string} instanceId - Instance ID
 * @property {string} containerId - Provider-specific container/VM ID
 * @property {string} gatewayEndpoint - WebSocket gateway endpoint
 * @property {string} [serverIp] - Server IP address (for VPS providers)
 * @property {string} [provider] - Provider identifier
 */

/**
 * @typedef {Object} StopResult
 * @property {string} status - Status ('stopped', 'error')
 * @property {string} instanceId - Instance ID
 */

/**
 * @typedef {Object} StatusResult
 * @property {string} instanceId - Instance ID
 * @property {string} status - Status ('running', 'stopped', 'error', 'initializing')
 */

/**
 * @typedef {Object} HealthResult
 * @property {string} status - Health status ('ok', 'degraded', 'error')
 * @property {string} timestamp - ISO timestamp
 * @property {Object} [details] - Additional health details
 */

/**
 * @typedef {Object} CapacityResult
 * @property {number} available - Available slots
 * @property {number} total - Total capacity
 * @property {number} used - Currently used slots
 */

/**
 * @typedef {Object} InstanceInfo
 * @property {string} instanceId - Instance ID
 * @property {string} containerId - Provider-specific container/VM ID
 * @property {string} status - Instance status
 * @property {string} [serverIp] - Server IP
 * @property {Date} createdAt - Creation timestamp
 */

/**
 * @typedef {Object} RestartResult
 * @property {string} status - Status ('restarted', 'error')
 * @property {string} instanceId - Instance ID
 */

/**
 * @typedef {Object} ExecResult
 * @property {number} exitCode - Exit code
 * @property {string} stdout - Standard output
 * @property {string} stderr - Standard error
 */

export default ComputeProviderInterface;
