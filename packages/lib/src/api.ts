export interface Instance {
  id: string;
  activator: string;
  channel: string;
  selectedModels: string[];
  status: string;
  gatewayEndpoint: string;
  createdAt: string;
  updatedAt?: string;
  memory?: string;
  cpus?: string;
}

export interface CreateInstanceRequest {
  activator: string;
  channel: string;
  channelConfig: {
    telegramBotToken?: string;
    phoneNumber?: string;
  };
  selectedModels?: string[];
}

export interface CreateInstanceResponse {
  instanceId: string;
  status: string;
  gatewayEndpoint: string;
  activator: string;
  channel: string;
  createdAt: string;
}

export class APIClient {
  private baseUrl: string;
  private token: string | null = null;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || '';
  }

  setBaseUrl(url: string) {
    this.baseUrl = url;
  }

  setToken(token: string) {
    this.token = token;
    if (typeof window !== 'undefined') {
      localStorage.setItem('authToken', token);
    }
  }

  getToken(): string | null {
    if (!this.token && typeof window !== 'undefined') {
      this.token = localStorage.getItem('authToken');
    }
    return this.token;
  }

  clearToken() {
    this.token = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('authToken');
    }
  }

  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    if (this.getToken()) {
      headers['Authorization'] = `Bearer ${this.getToken()}`;
    }

    return headers;
  }

  async getInstances(): Promise<Instance[]> {
    const response = await fetch(`${this.baseUrl}/api/instances`, {
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      throw new Error('Failed to fetch instances');
    }

    return response.json();
  }

  async getInstance(id: string): Promise<Instance> {
    const response = await fetch(`${this.baseUrl}/api/instances/${id}`, {
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      throw new Error('Failed to fetch instance');
    }

    return response.json();
  }

  async createInstance(data: CreateInstanceRequest): Promise<CreateInstanceResponse> {
    const response = await fetch(`${this.baseUrl}/api/instances/create`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Failed to create instance' }));
      throw new Error(error.error || 'Failed to create instance');
    }

    return response.json();
  }

  async stopInstance(id: string): Promise<{ instanceId: string; status: string; stoppedAt: string }> {
    const response = await fetch(`${this.baseUrl}/api/instances/${id}/stop`, {
      method: 'POST',
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to stop instance');
    }

    return response.json();
  }

  async getInstanceStatus(id: string): Promise<{ instanceId: string; status: string; lastChecked: string }> {
    const response = await fetch(`${this.baseUrl}/api/instances/${id}/status`, {
      method: 'POST',
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      throw new Error('Failed to fetch instance status');
    }

    return response.json();
  }

  async getHealth(): Promise<any> {
    const response = await fetch(`${this.baseUrl}/health`);
    return response.json();
  }

  async getBalance(): Promise<{ balanceUsd: number; instances: number; instanceCostUsd: number }> {
    const response = await fetch(`${this.baseUrl}/api/balance`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch balance');
    }
    return response.json();
  }

  async getTreasury(): Promise<{ base: string[]; solana: string[] }> {
    const response = await fetch(`${this.baseUrl}/api/treasury`);
    if (!response.ok) throw new Error('Failed to fetch treasury');
    return response.json();
  }

  async getPricing(): Promise<{
    instanceCostUsd: number;
    token: string;
    chains: {
      base: { tokenAddress: string; tokenPriceUsd: number; tokensPerInstance: number; decimals: number } | null;
      solana: { tokenAddress: string; tokenPriceUsd: number; tokensPerInstance: number; decimals: number } | null;
    };
  }> {
    const response = await fetch(`${this.baseUrl}/api/pricing`);
    if (!response.ok) throw new Error('Failed to fetch pricing');
    return response.json();
  }

  async verifyDeposit(chain: 'base' | 'solana', txHash: string): Promise<{
    balanceUsd: number;
    instances: number;
    creditedUsd: number;
    tokenAmount?: number;
    tokenPriceUsd?: number;
    instancesFromDeposit?: number;
    alreadyCredited?: boolean;
  }> {
    const response = await fetch(`${this.baseUrl}/api/deposits/verify`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ chain, txHash: txHash.trim() }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'Verification failed');
    }
    return response.json();
  }
}

export function createApiClient(baseUrl?: string) {
  return new APIClient(baseUrl);
}
