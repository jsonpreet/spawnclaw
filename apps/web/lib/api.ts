const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:6702";

import {
  getX402Client,
  initX402ClientFromWallet,
  resetX402Client,
  X402ClientWrapper,
  decodePaymentRequirements,
} from "./x402-client";

export function getX402PaymentRequirements(headers: Headers): any {
  const paymentHeader = headers.get("PAYMENT-REQUIRED");
  if (!paymentHeader) return null;

  try {
    let decoded;
    if (typeof Buffer !== "undefined") {
      decoded = JSON.parse(
        Buffer.from(paymentHeader, "base64").toString("utf-8"),
      );
    } else {
      decoded = JSON.parse(atob(paymentHeader));
    }

    return decodePaymentRequirements(decoded);
  } catch (e) {
    console.error("[x402] Failed to decode payment requirements:", e);
    return null;
  }
}

export interface Instance {
  id: string;
  activator: string;
  name?: string;
  channel: string;
  selectedModels: string[];
  status: string;
  gatewayEndpoint: string;
  gatewayToken?: string;
  serverIp?: string;
  port?: number;
  createdAt: string;
  updatedAt?: string;
  memory?: string;
  cpus?: string;
}

export interface CreateInstanceRequest {
  name?: string;
  activator: string;
  channel: string;
  channelConfig: {
    telegramBotToken?: string;
    phoneNumber?: string;
  };
  model?: string;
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

export type WalletSigner = {
  address: string;
  signTypedData?: (
    domain: Record<string, unknown>,
    types: Record<string, unknown>,
    primaryType: string,
    message: Record<string, unknown>,
  ) => Promise<string>;
};

export function formatX402Error(error: unknown): string {
  if (!error) return "An unknown error occurred";

  const message =
    typeof error === "string" ? error : (error as Error)?.message || "";

  if (message.includes("User rejected") || message.includes("user rejected")) {
    return "Payment was cancelled. If MetaMask showed a security warning, you can safely ignore it for legitimate x402 payments and try again.";
  }

  if (message.includes("chainId") && message.includes("must match")) {
    return "Please switch your wallet to Base network to complete the payment.";
  }

  if (message.includes("insufficient") || message.includes("Insufficient")) {
    return "Insufficient USDC balance. Please add more USDC to your wallet.";
  }

  if (message.includes("Failed to create payment payload")) {
    return "Unable to prepare payment. Please ensure your wallet is connected and try again.";
  }

  if (message.includes("deceptive") || message.includes("untrusted")) {
    return "MetaMask security warning: This is normal for x402 payments. The transaction only authorizes the exact payment amount shown. You can safely proceed.";
  }

  if (message.includes("Network request failed") || message.includes("fetch")) {
    return "Network error. Please check your connection and try again.";
  }

  return message || "Payment failed. Please try again.";
}

export class APIClient {
  private token: string | null = null;
  private walletSigner: WalletSigner | null = null;

  setToken(token: string) {
    this.token = token;
  }

  setWalletSigner(wallet: WalletSigner | null) {
    this.walletSigner = wallet;
    if (wallet) {
      initX402ClientFromWallet(wallet);
    } else {
      resetX402Client();
    }
  }

  getToken(): string | null {
    if (this.token) return this.token;

    if (typeof window !== "undefined") {
      try {
        const { getAuthToken } = require("@dynamic-labs/sdk-react-core");
        const dynamicToken = getAuthToken();
        if (dynamicToken) return dynamicToken;
      } catch {
        // Not in Dynamic context or SDK not loaded
      }
    }
    return null;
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

  private getX402Wrapper(): X402ClientWrapper | null {
    return getX402Client();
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
    const wrapper = this.getX402Wrapper();

    if (wrapper) {
      // fetchWithPayment automatically handles 402:
      // detects payment requirements, signs with wallet, and retries.
      const response = await wrapper.fetchWithPayment(
        `${API_URL}/api/instances/create`,
        {
          method: "POST",
          headers: this.getHeaders(),
          body: JSON.stringify(data),
        },
      );

      // If still 402 after auto-sign attempt (e.g. user rejected wallet popup),
      // surface the payment requirements so the UI can show a helpful error.
      if (response.status === 402) {
        const paymentReq = getX402PaymentRequirements(response.headers);
        if (paymentReq) {
          throw {
            requiresPayment: true,
            paymentRequirements: paymentReq,
            message: `Payment required: ${paymentReq.price} USDC`,
          };
        }
      }

      return this.handleResponse<CreateInstanceResponse>(
        response,
        "Failed to create instance",
      );
    }

    // Fallback without x402 wrapper (wallet signer not set)
    const response = await fetch(`${API_URL}/api/instances/create`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });

    if (response.status === 402) {
      const paymentReq = getX402PaymentRequirements(response.headers);
      throw {
        requiresPayment: true,
        paymentRequirements: paymentReq,
        message: paymentReq
          ? `Payment required: ${paymentReq.price} USDC`
          : "Payment required. Please connect your wallet to pay.",
      };
    }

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

  async restartOpenclaw(
    id: string,
  ): Promise<{ instanceId: string; status: string; message: string }> {
    const response = await fetch(
      `${API_URL}/api/instances/${id}/restart-openclaw`,
      {
        method: "POST",
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      instanceId: string;
      status: string;
      message: string;
    }>(response, "Failed to restart OpenClaw");
  }

  async updateInstanceName(
    id: string,
    name: string,
  ): Promise<{ success: boolean; name: string }> {
    const response = await fetch(`${API_URL}/api/instances/${id}/name`, {
      method: "PATCH",
      headers: {
        ...this.getHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name }),
    });
    return this.handleResponse<{ success: boolean; name: string }>(
      response,
      "Failed to update instance name",
    );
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

  async getInstanceHeartbeat(
    id: string,
  ): Promise<{ alive: boolean; status: string; containerId?: string }> {
    const response = await fetch(`${API_URL}/api/instances/${id}/heartbeat`, {
      method: "POST",
      headers: this.getHeaders(),
    });
    return this.handleResponse<{
      alive: boolean;
      status: string;
      containerId?: string;
    }>(response, "Failed to fetch heartbeat");
  }

  async getInstanceLogs(id: string): Promise<any> {
    const response = await fetch(`${API_URL}/api/instances/${id}/logs`, {
      headers: this.getHeaders(),
    });

    return this.handleResponse<any>(response, "Failed to fetch instance logs");
  }

  async getCronJobs(instanceId: string): Promise<any[]> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/cron/jobs`,
      {
        headers: this.getHeaders(),
      },
    );

    return this.handleResponse<any[]>(response, "Failed to fetch cron jobs");
  }

  async getCronStatus(instanceId: string): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/cron/status`,
      {
        headers: this.getHeaders(),
      },
    );

    return this.handleResponse<any>(response, "Failed to fetch cron status");
  }

  async addCronJob(instanceId: string, job: any): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/cron/jobs`,
      {
        method: "POST",
        headers: {
          ...this.getHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(job),
      },
    );

    return this.handleResponse<any>(response, "Failed to add cron job");
  }

  async updateCronJob(
    instanceId: string,
    jobId: string,
    patch: any,
  ): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/cron/jobs/${jobId}`,
      {
        method: "PATCH",
        headers: {
          ...this.getHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(patch),
      },
    );

    return this.handleResponse<any>(response, "Failed to update cron job");
  }

  async deleteCronJob(instanceId: string, jobId: string): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/cron/jobs/${jobId}`,
      {
        method: "DELETE",
        headers: this.getHeaders(),
      },
    );

    return this.handleResponse<any>(response, "Failed to delete cron job");
  }

  async runCronJob(instanceId: string, jobId: string): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/cron/jobs/${jobId}/run`,
      {
        method: "POST",
        headers: this.getHeaders(),
      },
    );

    return this.handleResponse<any>(response, "Failed to run cron job");
  }

  async getCronRuns(instanceId: string, jobId: string): Promise<any[]> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/cron/jobs/${jobId}/runs`,
      {
        headers: this.getHeaders(),
      },
    );

    return this.handleResponse<any[]>(response, "Failed to fetch cron runs");
  }

  async getHealth(): Promise<any> {
    const response = await fetch(`${API_URL}/health`);
    return response.json();
  }

  async getBalance(): Promise<{
    balance: number;
    packages: number;
    totalDeposits: number;
    totalPayments: number;
  }> {
    const response = await fetch(`${API_URL}/api/balance`, {
      headers: this.getHeaders(),
    });
    return this.handleResponse<{
      balance: number;
      packages: number;
      totalDeposits: number;
      totalPayments: number;
    }>(response, "Failed to fetch balance");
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

  async getAiProviders(): Promise<any[]> {
    const response = await fetch(`${API_URL}/api/config/ai-providers`);
    return this.handleResponse<any[]>(response, "Failed to fetch AI providers");
  }

  async getChannels(): Promise<any[]> {
    const response = await fetch(`${API_URL}/api/config/channels`);
    return this.handleResponse<any[]>(response, "Failed to fetch channels");
  }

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
    const wrapper = this.getX402Wrapper();

    if (wrapper) {
      const response = await wrapper.fetchWithPayment(
        `${API_URL}/api/credits/purchase`,
        {
          method: "POST",
          headers: this.getHeaders(),
          body: JSON.stringify({ packageId, couponCode }),
        },
      );

      if (response.status === 402) {
        const paymentReq = getX402PaymentRequirements(response.headers);
        if (paymentReq) {
          throw {
            requiresPayment: true,
            paymentRequirements: paymentReq,
            message: `Payment required: ${paymentReq.price} USDC`,
          };
        }
      }

      return this.handleResponse<any>(response, "Purchase failed");
    }

    // Fallback without x402 wrapper
    const response = await fetch(`${API_URL}/api/credits/purchase`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ packageId, couponCode }),
    });

    if (response.status === 402) {
      const paymentReq = getX402PaymentRequirements(response.headers);
      throw {
        requiresPayment: true,
        paymentRequirements: paymentReq,
        message: paymentReq
          ? `Payment required: ${paymentReq.price} USDC`
          : "Payment required. Please connect your wallet to pay.",
      };
    }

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

  async getX402Status(): Promise<{ enabled: boolean; message?: string }> {
    const response = await fetch(`${API_URL}/api/x402/status`);
    return this.handleResponse<any>(response, "Failed to fetch x402 status");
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

  async getTelegramPairingRequests(instanceId: string): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/pairing/telegram`,
      { headers: this.getHeaders() },
    );
    return this.handleResponse<any>(
      response,
      "Failed to fetch pairing requests",
    );
  }

  async approveTelegramPairing(
    instanceId: string,
    code: string,
    notify: boolean = false,
  ): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/pairing/telegram/approve`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ code, notify }),
      },
    );
    return this.handleResponse<any>(response, "Failed to approve pairing");
  }

  async generateWhatsAppQR(
    instanceId: string,
    force: boolean = false,
  ): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/whatsapp/qr`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ force }),
      },
    );
    return this.handleResponse<any>(response, "Failed to generate QR code");
  }

  async getWhatsAppStatus(instanceId: string): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/whatsapp/status`,
      { headers: this.getHeaders() },
    );
    return this.handleResponse<any>(
      response,
      "Failed to fetch WhatsApp status",
    );
  }

  async getAnalyticsSummary(): Promise<any> {
    const response = await fetch(`${API_URL}/api/analytics/summary`, {
      headers: this.getHeaders(),
    });
    return this.handleResponse<any>(
      response,
      "Failed to fetch analytics summary",
    );
  }

  async getInstanceAnalytics(instanceId: string): Promise<any> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/analytics`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<any>(
      response,
      "Failed to fetch instance analytics",
    );
  }

  async listWorkspaceFiles(
    instanceId: string,
    path: string = ".",
  ): Promise<{
    instanceId: string;
    path: string;
    files: Array<{ name: string; path: string; fullPath: string }>;
    count: number;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/workspace/files?path=${encodeURIComponent(path)}`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      instanceId: string;
      path: string;
      files: Array<{ name: string; path: string; fullPath: string }>;
      count: number;
    }>(response, "Failed to list workspace files");
  }

  async readWorkspaceFile(
    instanceId: string,
    filePath: string,
  ): Promise<{
    instanceId: string;
    path: string;
    content: string;
    size: number;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/workspace/file?path=${encodeURIComponent(filePath)}`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      instanceId: string;
      path: string;
      content: string;
      size: number;
    }>(response, "Failed to read workspace file");
  }

  async writeWorkspaceFile(
    instanceId: string,
    filePath: string,
    content: string,
  ): Promise<{
    success: boolean;
    instanceId: string;
    path: string;
    size: number;
    message: string;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/workspace/file`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ path: filePath, content }),
      },
    );
    return this.handleResponse<{
      success: boolean;
      instanceId: string;
      path: string;
      size: number;
      message: string;
    }>(response, "Failed to write workspace file");
  }

  async deleteWorkspaceFile(
    instanceId: string,
    filePath: string,
  ): Promise<{
    success: boolean;
    instanceId: string;
    path: string;
    message: string;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/workspace/file?path=${encodeURIComponent(filePath)}`,
      {
        method: "DELETE",
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      success: boolean;
      instanceId: string;
      path: string;
      message: string;
    }>(response, "Failed to delete workspace file");
  }

  async downloadWorkspaceZip(instanceId: string, path: string): Promise<Blob> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/workspace/zip?path=${encodeURIComponent(path)}`,
      {
        headers: this.getHeaders(),
      },
    );
    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({ error: "Download failed" }));
      throw new Error(error.error || "Failed to download zip");
    }
    return response.blob();
  }

  async getInstanceUsage(instanceId: string): Promise<{
    instanceId: string;
    keyHash: string;
    keyName: string;
    status: string;
    limitUsd: number;
    usageUsd: number;
    remainingUsd: number;
    percentUsed: number;
    lastSyncedAt: string | null;
    createdAt: string;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/usage`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      instanceId: string;
      keyHash: string;
      keyName: string;
      status: string;
      limitUsd: number;
      usageUsd: number;
      remainingUsd: number;
      percentUsed: number;
      lastSyncedAt: string | null;
      createdAt: string;
    }>(response, "Failed to fetch instance usage");
  }

  async allocateCreditsToInstance(
    instanceId: string,
    credits: number,
  ): Promise<{
    success: boolean;
    instanceId: string;
    creditsAllocated: number;
    usdAdded: number;
    newLimitUsd: number;
    previousLimitUsd: number;
    remainingCredits: number;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/credits/allocate`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ credits }),
      },
    );
    return this.handleResponse<{
      success: boolean;
      instanceId: string;
      creditsAllocated: number;
      usdAdded: number;
      newLimitUsd: number;
      previousLimitUsd: number;
      remainingCredits: number;
    }>(response, "Failed to allocate credits");
  }

  async listConfigDirectory(
    instanceId: string,
    subPath: string = ".openclaw",
  ): Promise<{
    instanceId: string;
    path: string;
    files: Array<{ name: string; path: string; type: string }>;
    directories: Array<{ name: string; path: string; type: string }>;
    totalFiles: number;
    totalDirectories: number;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/config/list?path=${encodeURIComponent(subPath)}`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      instanceId: string;
      path: string;
      files: Array<{ name: string; path: string; type: string }>;
      directories: Array<{ name: string; path: string; type: string }>;
      totalFiles: number;
      totalDirectories: number;
    }>(response, "Failed to list config directory");
  }

  async readConfigFile(
    instanceId: string,
    filePath: string = ".openclaw/openclaw.json",
  ): Promise<{
    instanceId: string;
    path: string;
    content: any;
    isJson: boolean;
    size: number;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/config/read?path=${encodeURIComponent(filePath)}`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      instanceId: string;
      path: string;
      content: any;
      isJson: boolean;
      size: number;
    }>(response, "Failed to read config file");
  }

  async getFileInfo(
    instanceId: string,
    filePath: string,
  ): Promise<{
    path: string;
    size: number;
    modified: string | null;
    created: string | null;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/config/info?path=${encodeURIComponent(filePath)}`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      path: string;
      size: number;
      modified: string | null;
      created: string | null;
    }>(response, "Failed to get file info");
  }

  async writeConfigFile(
    instanceId: string,
    filePath: string,
    content: any,
  ): Promise<{
    success: boolean;
    instanceId: string;
    path: string;
    size: number;
    message: string;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/config/write`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ path: filePath, content }),
      },
    );
    return this.handleResponse<{
      success: boolean;
      instanceId: string;
      path: string;
      size: number;
      message: string;
    }>(response, "Failed to write config file");
  }

  async changeModel(
    instanceId: string,
    model: string,
  ): Promise<{
    success: boolean;
    instanceId: string;
    previousModel: string;
    newModel: string;
    message: string;
    restartRequired: boolean;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/model`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ model }),
      },
    );
    return this.handleResponse<{
      success: boolean;
      instanceId: string;
      previousModel: string;
      newModel: string;
      message: string;
      restartRequired: boolean;
    }>(response, "Failed to change model");
  }

  async getTelegramConfig(instanceId: string): Promise<{
    instanceId: string;
    enabled: boolean;
    botToken: string | null;
    hasBotToken: boolean;
    dmPolicy: string;
    groupPolicy: string;
    allowFrom: string[];
    streamMode: string;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/telegram/config`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      instanceId: string;
      enabled: boolean;
      botToken: string | null;
      hasBotToken: boolean;
      dmPolicy: string;
      groupPolicy: string;
      allowFrom: string[];
      streamMode: string;
    }>(response, "Failed to fetch Telegram config");
  }

  async reconfigureTelegram(
    instanceId: string,
    config: {
      botToken?: string;
      dmPolicy?: "open" | "pairing";
      groupPolicy?: "open" | "allowlist";
      allowFrom?: string[];
    },
  ): Promise<{
    success: boolean;
    instanceId: string;
    updates: string[];
    message: string;
    restartRequired: boolean;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/telegram/reconfigure`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(config),
      },
    );
    return this.handleResponse<{
      success: boolean;
      instanceId: string;
      updates: string[];
      message: string;
      restartRequired: boolean;
    }>(response, "Failed to reconfigure Telegram");
  }

  async getSkills(instanceId: string): Promise<{
    instanceId: string;
    skills: Array<{
      name: string;
      description: string;
      emoji: string;
      enabled: boolean;
      hasApiKey: boolean;
      hasConfig: boolean;
    }>;
    totalSkills: number;
    enabledCount: number;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/skills`,
      {
        headers: this.getHeaders(),
      },
    );
    return this.handleResponse<{
      instanceId: string;
      skills: Array<{
        name: string;
        description: string;
        emoji: string;
        enabled: boolean;
        hasApiKey: boolean;
        hasConfig: boolean;
      }>;
      totalSkills: number;
      enabledCount: number;
    }>(response, "Failed to fetch skills");
  }

  async toggleSkill(
    instanceId: string,
    skillName: string,
    enabled: boolean,
  ): Promise<{
    success: boolean;
    instanceId: string;
    skillName: string;
    enabled: boolean;
    message: string;
    restartRequired: boolean;
  }> {
    const response = await fetch(
      `${API_URL}/api/instances/${instanceId}/skills/toggle`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ skillName, enabled }),
      },
    );
    return this.handleResponse<{
      success: boolean;
      instanceId: string;
      skillName: string;
      enabled: boolean;
      message: string;
      restartRequired: boolean;
    }>(response, "Failed to toggle skill");
  }

  async verifyDeposit(
    txHash: string,
    chain: "base" | "solana",
  ): Promise<{
    success: boolean;
    amount: string;
    newBalance: number;
    packages: number;
    message: string;
  }> {
    const response = await fetch(`${API_URL}/api/deposits/verify`, {
      method: "POST",
      headers: {
        ...this.getHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ txHash, chain }),
    });
    return this.handleResponse<{
      success: boolean;
      amount: string;
      newBalance: number;
      packages: number;
      message: string;
    }>(response, "Failed to verify deposit");
  }

  async getDeposits(): Promise<
    Array<{
      id: string;
      chain: string;
      tx_hash: string;
      from_address: string;
      amount: string;
      description: string;
      created_at: string;
    }>
  > {
    const response = await fetch(`${API_URL}/api/deposits`, {
      headers: this.getHeaders(),
    });
    return this.handleResponse<
      Array<{
        id: string;
        chain: string;
        tx_hash: string;
        from_address: string;
        amount: string;
        description: string;
        created_at: string;
      }>
    >(response, "Failed to fetch deposits");
  }

  async getTreasury(): Promise<{
    base: string[];
    solana: string[];
  }> {
    const response = await fetch(`${API_URL}/api/treasury`);
    return this.handleResponse<{
      base: string[];
      solana: string[];
    }>(response, "Failed to fetch treasury addresses");
  }
}

export const apiClient = new APIClient();
