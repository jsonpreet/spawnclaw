const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6702";

class AdminAPI {
  private token: string | null = null;

  setToken(token: string) {
    this.token = token;
  }

  clearToken() {
    this.token = null;
  }

  private headers(): HeadersInit {
    const h: HeadersInit = { "Content-Type": "application/json" };
    // Prefer Dynamic JWT over manually set token
    let token = this.token;
    try {
      const { getAuthToken } = require("@dynamic-labs/sdk-react-core");
      const dynamicToken = getAuthToken();
      if (dynamicToken) token = dynamicToken;
    } catch {
      // Not in Dynamic context
    }
    if (token) h["Authorization"] = `Bearer ${token}`;
    return h;
  }

  private async request<T>(path: string, opts?: RequestInit): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, {
      headers: this.headers(),
      ...opts,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const message =
        err?.error ||
        (res.status === 404
          ? "Not found (404)"
          : `Request failed: ${res.status}`);
      throw new Error(message);
    }
    return res.json();
  }

  // Auth
  async checkAuth(): Promise<{ isAdmin: boolean; wallet: string }> {
    return this.request("/api/admin/auth/check");
  }

  // Stats
  async getStats(): Promise<{
    totalUsers: number;
    totalInstances: number;
    runningInstances: number;
    stoppedInstances: number;
    userDepositsUsd: number;
    adminAdjustmentsUsd: number;
    totalProviders?: number;
  }> {
    return this.request("/api/admin/stats");
  }

  // Users
  async getUsers(): Promise<any[]> {
    return this.request("/api/admin/users");
  }

  async blockUser(id: string, blocked: boolean, reason?: string): Promise<any> {
    return this.request(`/api/admin/users/${id}/block`, {
      method: "PATCH",
      body: JSON.stringify({ blocked, reason }),
    });
  }

  // Instances
  async getInstances(): Promise<any[]> {
    return this.request("/api/admin/instances");
  }

  async getInstance(id: string): Promise<any> {
    return this.request(`/api/admin/instances/${id}`);
  }

  async getInstanceLogs(id: string): Promise<any> {
    return this.request(`/api/admin/instances/${id}/logs`);
  }

  async stopInstance(id: string): Promise<any> {
    return this.request(`/api/admin/instances/${id}/stop`, { method: "POST" });
  }

  async deleteInstance(
    id: string,
  ): Promise<{ deleted: boolean; instanceId: string }> {
    return this.request(`/api/admin/instances/${id}`, { method: "DELETE" });
  }

  async createInstanceForUser(data: {
    userId?: string;
    walletAddress?: string;
    skipCharge?: boolean;
    activator?: string;
    channel: string;
    channelConfig: Record<string, string>;
    selectedModels?: string[];
    model?: string;
  }): Promise<any> {
    return this.request("/api/admin/instances", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // Providers
  async getProviders(): Promise<any[]> {
    return this.request("/api/admin/providers");
  }

  async createProvider(data: any): Promise<any> {
    return this.request("/api/admin/providers", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateProvider(id: string, data: any): Promise<any> {
    return this.request(`/api/admin/providers/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteProvider(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}`, { method: "DELETE" });
  }

  async toggleProvider(id: string, enabled: boolean): Promise<any> {
    return this.request(`/api/admin/providers/${id}/enable`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    });
  }

  // Settings
  async getSettings(): Promise<Record<string, string>> {
    return this.request("/api/admin/settings");
  }

  async updateSettings(
    entries: { key: string; value: string }[],
  ): Promise<any> {
    return this.request("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({ settings: entries }),
    });
  }

  // Provisioning
  async provisionProvider(
    id: string,
    sshConfig: {
      host: string;
      port?: number;
      username?: string;
      password?: string;
      privateKey?: string;
      repoUrl?: string;
      githubToken?: string;
    },
  ): Promise<{ status: string }> {
    return this.request(`/api/admin/providers/${id}/provision`, {
      method: "POST",
      body: JSON.stringify(sshConfig),
    });
  }

  async getProvisioningStatus(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/provision/status`);
  }

  async cancelProvisioning(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/provision/cancel`, {
      method: "POST",
    });
  }

  getProvisioningStreamUrl(id: string): string {
    return `${API_URL}/api/admin/providers/${id}/provision/stream`;
  }

  // AI Providers
  async getAiProviders(): Promise<any[]> {
    return this.request("/api/admin/ai-providers");
  }

  async createAiProvider(data: any): Promise<any> {
    return this.request("/api/admin/ai-providers", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateAiProvider(id: string, data: any): Promise<any> {
    return this.request(`/api/admin/ai-providers/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteAiProvider(id: string): Promise<any> {
    return this.request(`/api/admin/ai-providers/${id}`, { method: "DELETE" });
  }

  async toggleAiProvider(id: string, enabled: boolean): Promise<any> {
    return this.request(`/api/admin/ai-providers/${id}/enable`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    });
  }

  async fetchAiModels(
    type: string,
    apiKey: string,
  ): Promise<{
    models: { id: string; name: string; context?: number; pricing?: any }[];
    count: number;
  }> {
    return this.request("/api/admin/ai-providers/fetch-models", {
      method: "POST",
      body: JSON.stringify({ type, api_key: apiKey }),
    });
  }

  // Channels
  async getChannels(): Promise<any[]> {
    return this.request("/api/admin/channels");
  }

  async createChannel(data: any): Promise<any> {
    return this.request("/api/admin/channels", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateChannel(id: string, data: any): Promise<any> {
    return this.request(`/api/admin/channels/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteChannel(id: string): Promise<any> {
    return this.request(`/api/admin/channels/${id}`, { method: "DELETE" });
  }

  async toggleChannel(id: string, enabled: boolean): Promise<any> {
    return this.request(`/api/admin/channels/${id}/enable`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    });
  }

  // Credit Packages
  async getCreditPackages(): Promise<any[]> {
    return this.request("/api/admin/credit-packages");
  }

  async createCreditPackage(data: any): Promise<any> {
    return this.request("/api/admin/credit-packages", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateCreditPackage(id: string, data: any): Promise<any> {
    return this.request(`/api/admin/credit-packages/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteCreditPackage(id: string): Promise<any> {
    return this.request(`/api/admin/credit-packages/${id}`, {
      method: "DELETE",
    });
  }

  // Coupons
  async getCoupons(): Promise<any[]> {
    return this.request("/api/admin/coupons");
  }

  async createCoupon(data: any): Promise<any> {
    return this.request("/api/admin/coupons", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateCoupon(id: string, data: any): Promise<any> {
    return this.request(`/api/admin/coupons/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteCoupon(id: string): Promise<any> {
    return this.request(`/api/admin/coupons/${id}`, { method: "DELETE" });
  }

  // Credits
  async grantCredits(data: {
    userId?: string;
    walletAddress?: string;
    amount: number;
    description?: string;
  }): Promise<any> {
    return this.request("/api/admin/credits/grant", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // Platform balance (USD) adjustments
  async grantBalance(data: {
    userId?: string;
    walletAddress?: string;
    amount: number;
    description?: string;
  }): Promise<any> {
    return this.request("/api/admin/balance/grant", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // Instance Packages
  async getInstancePackages(): Promise<any[]> {
    return this.request("/api/admin/instance-packages");
  }

  async createInstancePackage(data: any): Promise<any> {
    return this.request("/api/admin/instance-packages", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateInstancePackage(id: string, data: any): Promise<any> {
    return this.request(`/api/admin/instance-packages/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteInstancePackage(id: string): Promise<any> {
    return this.request(`/api/admin/instance-packages/${id}`, {
      method: "DELETE",
    });
  }

  // Billing
  async getBilling(): Promise<any[]> {
    return this.request("/api/admin/billing");
  }

  // x402 Payments
  async getX402Status(): Promise<{
    enabled: boolean;
    facilitator?: string;
    network?: string;
    prices?: {
      instanceCreate: string;
      creditPurchase: string;
    };
    currency?: string;
    message?: string;
  }> {
    return this.request("/api/x402/status");
  }

  async getX402Transactions(): Promise<any[]> {
    return this.request("/api/admin/x402/transactions");
  }

  // Provider Metrics
  async getProviderMetrics(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/metrics`);
  }

  // Provider Restart / Reinstall
  async restartProvider(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/restart`, {
      method: "POST",
    });
  }

  async reinstallProvider(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/reinstall`, {
      method: "POST",
    });
  }

  async updateServer(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/update`, {
      method: "POST",
    });
  }

  // Docker cleanup
  async clearDockerCache(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/docker-cache/clear`, {
      method: "POST",
    });
  }

  async pruneDockerImages(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/docker-images/prune`, {
      method: "POST",
    });
  }
}

export const adminApi = new AdminAPI();
