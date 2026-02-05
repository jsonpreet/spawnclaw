// User & Auth Types
export interface User {
  id: string;
  walletAddress: string;
  createdAt: Date;
  updatedAt: Date;
}

// Instance Types
export type InstanceStatus = 'running' | 'stopped' | 'pending' | 'error';
export type ChannelType = 'telegram' | 'whatsapp' | 'discord' | 'slack';
export type AIProvider = 'anthropic' | 'openai' | 'gemini' | 'zai' | 'vercel';

export interface Instance {
  id: string;
  userId: string;
  name: string;
  status: InstanceStatus;
  channel: ChannelType;
  aiProvider: AIProvider;
  activator: string;
  createdAt: Date;
  updatedAt: Date;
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

// Balance Types
export interface Balance {
  packages: number;
  credits: number;
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}
