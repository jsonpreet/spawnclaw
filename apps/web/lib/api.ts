const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6702";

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
  private token: string | null = null;

  // Legacy: kept for backward compatibility, dashboard pages call setToken(address)
  // but getToken() now prefers the Dynamic JWT
  setToken(token: string) {
    this.token = token;
  }

  getToken(): string | null {
    // Prefer Dynamic JWT over manually set token
    if (typeof window !== "undefined") {
      try {
        const { getAuthToken } = require("@dynamic-labs/sdk-react-core");
        const dynamicToken = getAuthToken();
        if (dynamicToken) return dynamicToken;
      } catch {
        // Not in Dynamic context or SDK not loaded
      }
    }
    return this.token;
  }

  clearToken() {
    this.token = null;
  }

  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };

    const token = this.getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
  }

  private async handleResponse<T>(
    response: Response,
    errorMessage: string,
  ): Promise<T> {
    if (!response.ok) {
      let errorDetails = "";
      try {
        const data = await response.json();
        errorDetails = data.error || data.message || JSON.stringify(data);
      } catch {
        try {
          errorDetails = await response.text();
        } catch {
          errorDetails = response.statusText;
        }
      }

      // Clean up common HTML error messages
      if (errorDetails.includes("<!DOCTYPE html>") || response.status === 404) {
        throw new Error(
          `${errorMessage} (Status ${response.status}: Route not found. The API server may need a restart to register new endpoints.)`,
        );
      }

      throw new Error(errorDetails || `${errorMessage} (${response.status})`);
    }

    return response.json();
  }

  async getInstances(): Promise<Instance[]> {
    const response = await fetch(`${API_URL}/api/instances`, {
      headers: this.getHeaders(),
    });

    return this.handleResponse<Instance[]>(
      response,
      "Failed to fetch instances",
    );
  }

  async getInstance(id: string): Promise<Instance> {
    const response = await fetch(`${API_URL}/api/instances/${id}`, {
      headers: this.getHeaders(),
    });

    return this.handleResponse<Instance>(response, "Failed to fetch instance");
  }

  async createInstance(
    data: CreateInstanceRequest,
  ): Promise<CreateInstanceResponse> {
    const response = await fetch(`${API_URL}/api/instances/create`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });

    return this.handleResponse<CreateInstanceResponse>(
      response,
      "Failed to create instance",
    );
  }

  async stopInstance(
    id: string,
  ): Promise<{ instanceId: string; status: string; stoppedAt: string }> {
    const response = await fetch(`${API_URL}/api/instances/${id}/stop`, {
      method: "POST",
      headers: this.getHeaders(),
    });

    return this.handleResponse<{
      instanceId: string;
      status: string;
      stoppedAt: string;
    }>(response, "Failed to stop instance");
  }

  async restartInstance(
    id: string,
  ): Promise<{ instanceId: string; status: string; restartedAt: string }> {
    const response = await fetch(`${API_URL}/api/instances/${id}/restart`, {
      method: "POST",
      headers: this.getHeaders(),
    });

    return this.handleResponse<{
      instanceId: string;
      status: string;
      restartedAt: string;
    }>(response, "Failed to restart instance");
  }

  async deleteInstance(
    id: string,
  ): Promise<{ deleted: boolean; instanceId: string }> {
    const response = await fetch(`${API_URL}/api/instances/${id}`, {
      method: "DELETE",
      headers: this.getHeaders(),
    });

    return this.handleResponse<{ deleted: boolean; instanceId: string }>(
      response,
      "Failed to delete instance",
    );
  }

  async getInstanceStatus(
    id: string,
  ): Promise<{ instanceId: string; status: string; lastChecked: string }> {
    const response = await fetch(`${API_URL}/api/instances/${id}/status`, {
      method: "POST",
      headers: this.getHeaders(),
    });

    return this.handleResponse<{
      instanceId: string;
      status: string;
      lastChecked: string;
    }>(response, "Failed to fetch instance status");
  }

  // Instance logs
  async getInstanceLogs(id: string): Promise<any> {
    const response = await fetch(`${API_URL}/api/instances/${id}/logs`, {
      headers: this.getHeaders(),
    });

    return this.handleResponse<any>(response, "Failed to fetch instance logs");
  }

  async getHealth(): Promise<any> {
    const response = await fetch(`${API_URL}/health`);
    return response.json();
  }

  async getBalance(): Promise<{ balance: number; packages: number }> {
    const response = await fetch(`${API_URL}/api/balance`, {
      headers: this.getHeaders(),
    });
    return this.handleResponse<{ balance: number; packages: number }>(
      response,
      "Failed to fetch balance",
    );
  }

  async getTreasury(): Promise<{ base: string[]; solana: string[] }> {
    const response = await fetch(`${API_URL}/api/treasury`);
    return this.handleResponse<{ base: string[]; solana: string[] }>(
      response,
      "Failed to fetch treasury",
    );
  }

  async verifyDeposit(
    chain: "base" | "solana",
    txHash: string,
  ): Promise<{
    balance: number;
    packages: number;
    credited: number;
    alreadyCredited?: boolean;
  }> {
    const response = await fetch(`${API_URL}/api/deposits/verify`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ chain, txHash: txHash.trim() }),
    });
    return this.handleResponse<{
      balance: number;
      packages: number;
      credited: number;
      alreadyCredited?: boolean;
    }>(response, "Verification failed");
  }

  // Public config endpoints (no auth needed)
  async getAiProviders(): Promise<any[]> {
    const response = await fetch(`${API_URL}/api/config/ai-providers`);
    return this.handleResponse<any[]>(response, "Failed to fetch AI providers");
  }

  async getChannels(): Promise<any[]> {
    const response = await fetch(`${API_URL}/api/config/channels`);
    return this.handleResponse<any[]>(response, "Failed to fetch channels");
  }

  // Credits
  async getCredits(): Promise<{
    credits: number;
    monthlyFree: number;
    lastFreeAt: string | null;
  }> {
    const response = await fetch(`${API_URL}/api/credits`, {
      headers: this.getHeaders(),
    });
    return this.handleResponse<{
      credits: number;
      monthlyFree: number;
      lastFreeAt: string | null;
    }>(response, "Failed to fetch credits");
  }

  async getCreditPackages(): Promise<any[]> {
    const response = await fetch(`${API_URL}/api/credits/packages`);
    return this.handleResponse<any[]>(
      response,
      "Failed to fetch credit packages",
    );
  }

  async purchaseCredits(packageId: string, couponCode?: string): Promise<any> {
    const response = await fetch(`${API_URL}/api/credits/purchase`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ packageId, couponCode }),
    });
    return this.handleResponse<any>(response, "Purchase failed");
  }

  async getCreditHistory(): Promise<any[]> {
    const response = await fetch(`${API_URL}/api/credits/history`, {
      headers: this.getHeaders(),
    });
    return this.handleResponse<any[]>(
      response,
      "Failed to fetch credit history",
    );
  }

  async getInstancePackages(): Promise<any[]> {
    const response = await fetch(`${API_URL}/api/config/instance-packages`);
    return this.handleResponse<any[]>(
      response,
      "Failed to fetch instance packages",
    );
  }

  async getPricing(): Promise<any> {
    const response = await fetch(`${API_URL}/api/pricing`);
    return this.handleResponse<any>(response, "Failed to fetch pricing");
  }

  async getBilling(): Promise<any[]> {
    const response = await fetch(`${API_URL}/api/billing`, {
      headers: this.getHeaders(),
    });
    return this.handleResponse<any[]>(response, "Failed to fetch billing");
  }

  async validateCoupon(code: string): Promise<any> {
    const response = await fetch(`${API_URL}/api/coupons/validate`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ code }),
    });
    return this.handleResponse<any>(response, "Invalid coupon");
  }

  // Spawn-agent methods (via proxy)
  private getSpawnAgentHeaders(): HeadersInit {
    const secret = process.env.NEXT_PUBLIC_SPAWNCLAW_SECRET || "";
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secret}`,
    };
  }

  async getTelegramPairingRequests(instanceId: string): Promise<any> {
    // Same-origin: Next.js API route /api/proxy forwards to spawn-agent
    const response = await fetch(
      `/api/proxy?path=/pairing/telegram/${instanceId}`,
      { headers: this.getSpawnAgentHeaders() },
    );
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const msg =
        [err.details, err.error, err.message].find(
          (s) => typeof s === "string",
        ) || `Failed to fetch pairing requests (${response.status})`;
      throw new Error(String(msg));
    }
    return response.json();
  }

  async approveTelegramPairing(
    instanceId: string,
    code: string,
    notify: boolean = false,
  ): Promise<any> {
    const response = await fetch(
      `/api/proxy?path=/pairing/telegram/${instanceId}/approve`,
      {
        method: "POST",
        headers: this.getSpawnAgentHeaders(),
        body: JSON.stringify({ code, notify }),
      },
    );
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const msg =
        [err.details, err.error, err.message].find(
          (s) => typeof s === "string",
        ) || `Failed to approve pairing (${response.status})`;
      throw new Error(String(msg));
    }
    return response.json();
  }

  async getWhatsAppQR(instanceId: string): Promise<any> {
    const response = await fetch(`/api/proxy?path=/whatsapp/${instanceId}/qr`, {
      headers: this.getSpawnAgentHeaders(),
    });
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const msg =
        [err.details, err.error, err.message].find(
          (s) => typeof s === "string",
        ) || `Failed to fetch QR code (${response.status})`;
      throw new Error(String(msg));
    }
    return response.json();
  }

  async generateWhatsAppQR(
    instanceId: string,
    force: boolean = false,
  ): Promise<any> {
    const response = await fetch(`/api/proxy?path=/whatsapp/qr/${instanceId}`, {
      method: "POST",
      headers: this.getSpawnAgentHeaders(),
      body: JSON.stringify({ force }),
    });
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const msg =
        [err.details, err.error, err.message].find(
          (s) => typeof s === "string",
        ) || `Failed to generate QR code (${response.status})`;
      throw new Error(String(msg));
    }
    return response.json();
  }

  async getWhatsAppStatus(instanceId: string): Promise<any> {
    const response = await fetch(
      `/api/proxy?path=/whatsapp/status/${instanceId}`,
      { headers: this.getSpawnAgentHeaders() },
    );
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const msg =
        [err.details, err.error, err.message].find(
          (s) => typeof s === "string",
        ) || `Failed to fetch WhatsApp status (${response.status})`;
      throw new Error(String(msg));
    }
    return response.json();
  }

  async getAnalyticsSummary(): Promise<any> {
    const response = await fetch(`/api/proxy?path=/analytics/summary/all`, {
      headers: this.getSpawnAgentHeaders(),
    });
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const msg =
        [err.details, err.error, err.message].find(
          (s) => typeof s === "string",
        ) || `Failed to fetch analytics summary (${response.status})`;
      throw new Error(String(msg));
    }
    return response.json();
  }

  async getInstanceAnalytics(instanceId: string): Promise<any> {
    const response = await fetch(`/api/proxy?path=/analytics/${instanceId}`, {
      headers: this.getSpawnAgentHeaders(),
    });
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const msg =
        [err.details, err.error, err.message].find(
          (s) => typeof s === "string",
        ) || `Failed to fetch instance analytics (${response.status})`;
      throw new Error(String(msg));
    }
    return response.json();
  }
}

export const apiClient = new APIClient();
