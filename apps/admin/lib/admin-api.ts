const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:6702';

class AdminAPI {
  private token: string | null = null;

  setToken(token: string) {
    this.token = token;
  }

  clearToken() {
    this.token = null;
  }

  private headers(): HeadersInit {
    const h: HeadersInit = { 'Content-Type': 'application/json' };
    if (this.token) h['Authorization'] = `Bearer ${this.token}`;
    return h;
  }

  private async request<T>(path: string, opts?: RequestInit): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, {
      headers: this.headers(),
      ...opts,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Request failed: ${res.status}`);
    }
    return res.json();
  }

  // Auth
  async checkAuth(): Promise<{ isAdmin: boolean; wallet: string }> {
    return this.request('/api/admin/auth/check');
  }

  // Stats
  async getStats(): Promise<{
    totalUsers: number;
    totalInstances: number;
    runningInstances: number;
    stoppedInstances: number;
    totalDepositsUsd: number;
  }> {
    return this.request('/api/admin/stats');
  }

  // Users
  async getUsers(): Promise<any[]> {
    return this.request('/api/admin/users');
  }

  async blockUser(id: string, blocked: boolean, reason?: string): Promise<any> {
    return this.request(`/api/admin/users/${id}/block`, {
      method: 'PATCH',
      body: JSON.stringify({ blocked, reason }),
    });
  }

  // Instances
  async getInstances(): Promise<any[]> {
    return this.request('/api/admin/instances');
  }

  async getInstance(id: string): Promise<any> {
    return this.request(`/api/admin/instances/${id}`);
  }

  async stopInstance(id: string): Promise<any> {
    return this.request(`/api/admin/instances/${id}/stop`, { method: 'POST' });
  }

  // Providers
  async getProviders(): Promise<any[]> {
    return this.request('/api/admin/providers');
  }

  async createProvider(data: any): Promise<any> {
    return this.request('/api/admin/providers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateProvider(id: string, data: any): Promise<any> {
    return this.request(`/api/admin/providers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteProvider(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}`, { method: 'DELETE' });
  }

  async toggleProvider(id: string, enabled: boolean): Promise<any> {
    return this.request(`/api/admin/providers/${id}/enable`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
  }

  // Settings
  async getSettings(): Promise<Record<string, string>> {
    return this.request('/api/admin/settings');
  }

  async updateSettings(entries: { key: string; value: string }[]): Promise<any> {
    return this.request('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings: entries }),
    });
  }

  // Provisioning
  async provisionProvider(id: string, sshConfig: {
    host: string; port?: number; username?: string;
    password?: string; privateKey?: string; repoUrl?: string;
    githubToken?: string;
  }): Promise<{ status: string }> {
    return this.request(`/api/admin/providers/${id}/provision`, {
      method: 'POST',
      body: JSON.stringify(sshConfig),
    });
  }

  async getProvisioningStatus(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/provision/status`);
  }

  async cancelProvisioning(id: string): Promise<any> {
    return this.request(`/api/admin/providers/${id}/provision/cancel`, { method: 'POST' });
  }

  getProvisioningStreamUrl(id: string): string {
    return `${API_URL}/api/admin/providers/${id}/provision/stream`;
  }
}

export const adminApi = new AdminAPI();
