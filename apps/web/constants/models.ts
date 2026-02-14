export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  description: string;
  isNew?: boolean;
  isPopular?: boolean;
}

// All available AI models
export const AVAILABLE_MODELS: ModelInfo[] = [
  // Newest models
  {
    id: "minimax/minimax-m2.5",
    name: "Minimax M2.5",
    provider: "Minimax",
    description: "Best for coding, cheaper than Opus",
    isNew: true,
    isPopular: false,
  },
  {
    id: "z-ai/glm-5",
    name: "GLM-5",
    provider: "Z-AI",
    description: "Latest GLM model",
    isNew: true,
    isPopular: false,
  },
  {
    id: "qwen/qwen3-max-thinking",
    name: "Qwen3 Max Thinking",
    provider: "Qwen",
    description: "Advanced reasoning",
    isNew: true,
    isPopular: false,
  },
  {
    id: "anthropic/claude-opus-4.6",
    name: "Claude Opus 4.6",
    provider: "Anthropic",
    description: "Best for coding, premium",
    isNew: true,
    isPopular: true,
  },
  {
    id: "stepfun/step-3.5-flash:free",
    name: "Step 3.5 Flash",
    provider: "StepFun",
    description: "Free tier available",
    isNew: true,
    isPopular: false,
  },
  {
    id: "moonshotai/kimi-k2.5",
    name: "Kimi K2.5",
    provider: "Moonshot",
    description: "Latest Kimi model",
    isNew: true,
    isPopular: true,
  },
  {
    id: "minimax/minimax-m2-her",
    name: "Minimax M2 HER",
    provider: "Minimax",
    description: "Human-like reasoning",
    isNew: true,
    isPopular: false,
  },
  {
    id: "z-ai/glm-4.7-flash",
    name: "GLM-4.7 Flash",
    provider: "Z-AI",
    description: "Fast and efficient",
    isNew: true,
    isPopular: false,
  },
  {
    id: "openai/gpt-5.2-codex",
    name: "GPT-5.2 Codex",
    provider: "OpenAI",
    description: "Programming focused",
    isNew: true,
    isPopular: false,
  },
  {
    id: "minimax/minimax-m2.1",
    name: "Minimax M2.1",
    provider: "Minimax",
    description: "Programming optimized",
    isNew: true,
    isPopular: true,
  },
  {
    id: "z-ai/glm-4.7",
    name: "GLM-4.7",
    provider: "Z-AI",
    description: "Programming optimized",
    isNew: true,
    isPopular: false,
  },
  {
    id: "google/gemini-3-flash-preview",
    name: "Gemini 3 Flash Preview",
    provider: "Google",
    description: "Latest flash preview",
    isNew: true,
    isPopular: true,
  },
  {
    id: "openai/gpt-5.2-chat",
    name: "GPT-5.2 Chat",
    provider: "OpenAI",
    description: "Chat optimized",
    isNew: true,
    isPopular: false,
  },
  {
    id: "openrouter/openai/gpt-5.2",
    name: "GPT-5.2",
    provider: "OpenAI",
    description: "Latest GPT model",
    isNew: true,
    isPopular: false,
  },
  // Popular models
  {
    id: "openrouter/deepseek/deepseek-v3.2",
    name: "DeepSeek V3.2",
    provider: "DeepSeek",
    description: "Popular choice",
    isNew: false,
    isPopular: true,
  },
  {
    id: "openrouter/anthropic/claude-sonnet-4.5",
    name: "Claude Sonnet 4.5",
    provider: "Anthropic",
    description: "Balanced performance",
    isNew: false,
    isPopular: true,
  },
  {
    id: "x-ai/grok-4.1-fast",
    name: "Grok 4.1 Fast",
    provider: "xAI",
    description: "Fast and fun",
    isNew: false,
    isPopular: true,
  },
  {
    id: "google/gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "Google",
    description: "Popular flash model",
    isNew: false,
    isPopular: true,
  },
  {
    id: "openai/gpt-5-nano",
    name: "GPT-5 Nano",
    provider: "OpenAI",
    description: "Fast and cheap",
    isNew: false,
    isPopular: true,
  },
  {
    id: "openrouter/anthropic/claude-haiku-4.5",
    name: "Claude Haiku 4.5",
    provider: "Anthropic",
    description: "Fast and affordable",
    isNew: false,
    isPopular: true,
  },
  {
    id: "openrouter/openai/gpt-4o-mini",
    name: "GPT-4o Mini",
    provider: "OpenAI",
    description: "Mini but powerful",
    isNew: false,
    isPopular: true,
  },
  // Other models
  {
    id: "openrouter/openai/gpt-4o",
    name: "GPT-4o",
    provider: "OpenAI",
    description: "Fast and capable",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/anthropic/claude-3.5-sonnet",
    name: "Claude 3.5 Sonnet",
    provider: "Anthropic",
    description: "Excellent reasoning",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/google/gemini-1.5-pro",
    name: "Gemini 1.5 Pro",
    provider: "Google",
    description: "Great for long context",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/meta-llama/llama-3.1-70b-instruct",
    name: "Llama 3.1 70B",
    provider: "Meta",
    description: "Open source",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/nousresearch/hermes-3-llama-3.1-405b",
    name: "Hermes 3 405B",
    provider: "Nous",
    description: "Open source large",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/mistralai/mistral-large",
    name: "Mistral Large",
    provider: "Mistral",
    description: "European quality",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/cohere/command-r-plus",
    name: "Command R+",
    provider: "Cohere",
    description: "Enterprise focused",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/deepseek/deepseek-r1",
    name: "DeepSeek R1",
    provider: "DeepSeek",
    description: "Reasoning model",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/openai/o1",
    name: "OpenAI O1",
    provider: "OpenAI",
    description: "Advanced reasoning",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/google/gemini-2.0-flash-exp",
    name: "Gemini 2.0 Flash",
    provider: "Google",
    description: "Latest fast model",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/meta-llama/llama-3.3-70b-instruct",
    name: "Llama 3.3 70B",
    provider: "Meta",
    description: "Latest Llama",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openai/o1-pro",
    name: "O1 Pro",
    provider: "OpenAI",
    description: "Premium reasoning",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/x-ai/grok-2-1212",
    name: "Grok 2",
    provider: "xAI",
    description: "Fun & informative",
    isNew: false,
    isPopular: false,
  },
  {
    id: "openrouter/qwen/qwen-2.5-72b-instruct",
    name: "Qwen 2.5 72B",
    provider: "Alibaba",
    description: "Great value",
    isNew: false,
    isPopular: false,
  },
];

// Auto model ID
export const AUTO_MODEL_ID = "openrouter/auto";

// Featured models to show in the new instance creation page
// These are the latest/best models for quick selection
export const FEATURED_MODELS: ModelInfo[] = [
  {
    id: "minimax/minimax-m2.5",
    name: "Minimax M2.5",
    provider: "Minimax",
    description: "Best for coding, cheaper than Opus",
    isNew: true,
    isPopular: false,
  },
  {
    id: "z-ai/glm-5",
    name: "GLM-5",
    provider: "Z-AI",
    description: "Latest GLM model",
    isNew: true,
    isPopular: false,
  },
  {
    id: "openrouter/openai/gpt-4o",
    name: "GPT 4o",
    provider: "OpenAI",
    description: "Fast and capable",
    isNew: false,
    isPopular: true,
  },
  {
    id: "openrouter/anthropic/claude-sonnet-4.5",
    name: "Claude Opus 4.5",
    provider: "Anthropic",
    description: "Balanced performance",
    isNew: false,
    isPopular: true,
  },
  {
    id: "google/gemini-3-flash-preview",
    name: "Gemini 3 Flash",
    provider: "Google",
    description: "Latest flash preview",
    isNew: true,
    isPopular: true,
  },
  {
    id: "stepfun/step-3.5-flash:free",
    name: "Step 3.5 Flash",
    provider: "StepFun",
    description: "Free tier available",
    isNew: true,
    isPopular: false,
  },
  {
    id: "moonshotai/kimi-k2.5",
    name: "Kimi K2.5",
    provider: "Moonshot",
    description: "Latest Kimi model",
    isNew: true,
    isPopular: true,
  },
  {
    id: "minimax/minimax-m2-her",
    name: "Minimax M2 HER",
    provider: "Minimax",
    description: "Human-like reasoning",
    isNew: true,
    isPopular: false,
  },
  {
    id: AUTO_MODEL_ID,
    name: "Auto",
    provider: "OpenRouter",
    description: "Automatically selects the best model",
    isNew: false,
    isPopular: false,
  },
];

// Helper function to get model name by ID
export function getModelNameById(modelId: string): string {
  const model = AVAILABLE_MODELS.find((m) => m.id === modelId);
  if (model) return model.name;

  // Check featured models
  const featured = FEATURED_MODELS.find((m) => m.id === modelId);
  if (featured) return featured.name;

  // Fallback: take part after /, capitalize words, replace version hyphens with dots
  const raw = modelId.split("/").pop() || modelId;
  return raw
    .replace(/-preview$/, "")
    .replace(/(\d+)-(\d+)/g, "$1.$2")
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

// Helper function to get provider label
export function getProviderLabel(modelId: string): string {
  const model = AVAILABLE_MODELS.find((m) => m.id === modelId);
  if (model) return model.provider;

  const featured = FEATURED_MODELS.find((m) => m.id === modelId);
  if (featured) return featured.provider;

  const provider = modelId.split("/")[0];
  const labels: Record<string, string> = {
    google: "Google",
    openai: "OpenAI",
    anthropic: "Anthropic",
    openrouter: "OpenRouter",
  };
  return labels[provider] || provider;
}
