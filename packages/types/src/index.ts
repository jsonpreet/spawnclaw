// User & Auth Types
export interface User {
  id: string;
  walletAddress: string;
  packageType?: string;
  hasPaid?: number;
  apiKey?: string;
  blockedAt?: Date | null;
  blockedReason?: string | null;
  balance: string; // Stored as numeric string in DB (USD value)
  createdAt: Date;
  updatedAt: Date;
}

// Instance Types
export type InstanceStatus = 'running' | 'stopped' | 'pending' | 'initializing' | 'error';
export type ChannelType = 'telegram' | 'whatsapp' | 'discord' | 'slack';
export type AIProvider = 'anthropic' | 'openai' | 'gemini' | 'zai' | 'vercel';

export interface Instance {
  id: string;
  userId: string;
  activator: string;
  channel: ChannelType;
  channelConfig?: string; // JSON string
  selectedModels?: string[]; // Parsed from JSON
  gatewayEndpoint?: string;
  containerId?: string;
  status: InstanceStatus;
  memory?: string;
  cpus?: string;
  providerId?: string;
  serverIp?: string;
  providerInstanceId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface InstanceChannel {
  id: string;
  instanceId: string;
  channelType: ChannelType;
  token?: string;
  allowlist?: string;
}

export interface ChannelConfig {
  telegramBotToken?: string;
  phoneNumber?: string;
  discordToken?: string;
  slackToken?: string;
}

export interface CreateInstancePayload {
  activator: string;
  channel: ChannelType;
  channelConfig: ChannelConfig;
  selectedModels?: string[];
}

export interface CreateInstanceResponse {
  instanceId: string;
  status: InstanceStatus;
  gatewayEndpoint?: string;
  activator: string;
  channel: ChannelType;
  providerId?: string;
  providerType?: string;
  createdAt: string;
}

// Balance Types (USD-based)
export interface Balance {
  balanceUsd: number;
  instances: number; // Available instances based on $15/instance
  instanceCostUsd: number;
}

// Deposit Types
export interface Deposit {
  id: string;
  userId: string;
  chain: 'base' | 'solana';
  txHash: string;
  fromAddress: string;
  amount: string; // USD value as string
  createdAt: Date;
}

export interface VerifyDepositResponse {
  balanceUsd: number;
  instances: number;
  creditedUsd: number;
  tokenAmount?: number;
  tokenPriceUsd?: number;
  instancesFromDeposit?: number;
  alreadyCredited?: boolean;
}

// Payment Types
export interface Payment {
  id: string;
  userId: string;
  amount: string;
  currency: string;
  status: 'pending' | 'completed' | 'failed';
  externalId?: string;
  packageType?: string;
  createdAt: Date;
}

// Pricing Types
export interface PricingInfo {
  instanceCostUsd: number;
  token: string;
  chains: {
    base: ChainPricing | null;
    solana: ChainPricing | null;
  };
}

export interface ChainPricing {
  tokenAddress: string;
  tokenPriceUsd: number;
  tokensPerInstance: number;
  decimals: number;
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface ApiError {
  error: string;
  [key: string]: unknown;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

// Compute Provider Types
export interface ComputeProvider {
  id: string;
  name: string;
  type: 'docker' | 'proxmox' | 'hetzner';
  enabled: boolean;
  priority: number;
  region?: string;
  costPerHour?: number;
}

export interface ComputeCapacity {
  available: number;
  total: number;
  used: number;
  providers?: Record<string, { available: number; total: number; used: number }>;
}

export interface ComputeHealth {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  providers?: Record<string, { status: string; error?: string }>;
  summary?: {
    total: number;
    healthy: number;
    unhealthy: number;
  };
}
