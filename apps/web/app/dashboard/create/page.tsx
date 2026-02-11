"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient } from "@/lib/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";

type Step = 1 | 2 | 3;
const AUTO_MODEL_ID = "openrouter/auto";

// Clean display name: remove provider prefix, replace hyphens with dots for versions
function getModelName(modelId: string) {
  // Known friendly names
  const names: Record<string, string> = {
    [AUTO_MODEL_ID]: "Auto",
    "google/gemini-2.0-flash": "Gemini 2.0 Flash",
    "google/gemini-2.5-flash-preview": "Gemini 2.5 Flash",
    "google/gemini-3-flash-preview": "Gemini 3 Flash",
    "openai/gpt-4o": "GPT 4o",
    "openai/gpt-4o-mini": "GPT 4o Mini",
    "openai/gpt-5.2": "GPT 5.2",
    "anthropic/claude-sonnet-4-5": "Claude Sonnet 4.5",
    "anthropic/claude-opus-4-5": "Claude Opus 4.5",
    "anthropic/claude-haiku-3-5": "Claude Haiku 3.5",
  };
  if (names[modelId]) return names[modelId];

  // Fallback: take part after /, capitalize words, replace version hyphens with dots
  const raw = modelId.split("/").pop() || modelId;
  return raw
    .replace(/-preview$/, "")
    .replace(/(\d+)-(\d+)/g, "$1.$2")
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function getProviderLabel(modelId: string) {
  const provider = modelId.split("/")[0];
  const labels: Record<string, string> = {
    google: "Google",
    openai: "OpenAI",
    anthropic: "Anthropic",
    openrouter: "OpenRouter",
  };
  return labels[provider] || provider;
}

function ModelIcon({
  modelId,
  className,
}: {
  modelId: string;
  className?: string;
}) {
  const provider = modelId.split("/")[0];

  if (provider === "anthropic") {
    return (
      <Image
        src="/claude_icon.png"
        alt="Claude"
        width={20}
        height={20}
        className={className}
      />
    );
  }

  if (provider === "openai") {
    return (
      <Image
        src="/openai_icon.png"
        alt="OpenAI"
        width={20}
        height={20}
        className={className}
      />
    );
  }

  if (provider === "google") {
    return (
      <Image
        src="/gemini_icon.png"
        alt="Gemini"
        width={20}
        height={20}
        className={className}
      />
    );
  }

  if (provider === "openrouter") {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none">
        <path
          d="M12 4.5c-4.1 0-7.5 3.4-7.5 7.5s3.4 7.5 7.5 7.5 7.5-3.4 7.5-7.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    );
  }

  // Fallback
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="12" r="10" />
    </svg>
  );
}

export default function CreateInstanceWizard() {
  const router = useRouter();
  const { address, isConnected } = useWallet();
  const [step, setStep] = useState<Step>(1);
  const [packages, setPackages] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [aiProviders, setAiProviders] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>(
    {},
  );

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      apiClient
        .getBalance()
        .then((d) => setPackages(d.packages))
        .catch(() => setPackages(0));
    }
    apiClient
      .getAiProviders()
      .then(setAiProviders)
      .catch(() => {});
    apiClient
      .getChannels()
      .then(setChannels)
      .catch(() => {});
  }, [isConnected, address]);

  const [formData, setFormData] = useState({
    channel: "",
    channelConfig: {} as Record<string, string>,
    selectedModel: "",
    // Track which provider the selected model belongs to
    aiProvider: "",
    // Telegram DM policy: "pairing" (default) or "open"
    telegramDmPolicy: "pairing" as "pairing" | "open",
  });

  // Collect all available models from all providers into a flat list
  const allModels: { id: string; providerId: string }[] = [];
  const seenModelIds = new Set<string>();
  for (const provider of aiProviders) {
    const models: string[] = Array.isArray(provider.models)
      ? provider.models
      : typeof provider.models === "string"
        ? (() => {
            try {
              return JSON.parse(provider.models);
            } catch {
              return provider.models
                .split(",")
                .map((s: string) => s.trim())
                .filter(Boolean);
            }
          })()
        : [];
    for (const m of models) {
      if (!m || seenModelIds.has(m)) continue;
      seenModelIds.add(m);
      allModels.push({ id: m, providerId: provider.id });
    }
  }
  if (!seenModelIds.has(AUTO_MODEL_ID)) {
    allModels.push({ id: AUTO_MODEL_ID, providerId: "openrouter" });
  }

  // Set defaults when data loads
  useEffect(() => {
    if (allModels.length > 0 && !formData.selectedModel) {
      setFormData((prev) => ({
        ...prev,
        selectedModel: allModels[0].id,
        aiProvider: allModels[0].providerId,
      }));
    }
  }, [aiProviders]);

  useEffect(() => {
    if (channels.length > 0 && !formData.channel) {
      setFormData((prev) => ({ ...prev, channel: channels[0].id }));
    }
  }, [channels]);

  const currentChannel = channels.find((c) => c.id === formData.channel);
  const channelConfigSchema: {
    key: string;
    label: string;
    type: string;
    placeholder?: string;
  }[] = currentChannel
    ? typeof currentChannel.config_schema === "string"
      ? JSON.parse(currentChannel.config_schema || "[]")
      : currentChannel.config_schema || []
    : [];

  const validateStep = (currentStep: Step): boolean => {
    setError("");
    switch (currentStep) {
      case 1:
        if (!formData.selectedModel) {
          setError("Please select an AI model");
          return false;
        }
        return true;
      case 2:
        if (!formData.channel) {
          setError("Please select a channel");
          return false;
        }
        for (const field of channelConfigSchema) {
          if (!formData.channelConfig[field.key]) {
            setError(`Please enter ${field.label}`);
            return false;
          }
        }
        return true;
      case 3:
        return true;
      default:
        return false;
    }
  };

  const nextStep = () => {
    if (validateStep(step)) {
      setError("");
      setStep((prev) => (prev + 1) as Step);
    }
  };

  const prevStep = () => {
    if (step > 1) {
      setError("");
      setStep((prev) => (prev - 1) as Step);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(step)) return;

    setLoading(true);
    setError("");

    try {
      apiClient.setToken(address!);

      // Prepare channel config with Telegram DM policy if applicable
      const finalChannelConfig = { ...formData.channelConfig };

      // Add Telegram DM policy to environment variables
      if (formData.channel === "telegram") {
        // If open mode selected, set TELEGRAM_ALLOW_ALL flag
        if (formData.telegramDmPolicy === "open") {
          finalChannelConfig.TELEGRAM_ALLOW_ALL = "true";
        }
      }

      const response = await apiClient.createInstance({
        activator: "general",
        channel: formData.channel,
        channelConfig: finalChannelConfig,
        model: formData.selectedModel,
        selectedModels: [formData.selectedModel],
      });

      router.push(`/dashboard/instances/${response.instanceId}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="max-w-md mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="font-display font-bold text-xl mb-3 text-dark">
            Connect Your Wallet
          </h2>
          <p className="text-muted text-sm mb-6">
            Please connect your crypto wallet to create an instance
          </p>
          <Link href="/" className="btn-primary">
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  const hasPackage = packages !== null && packages >= 1;

  const steps = [
    { num: 1, label: "AI Model" },
    { num: 2, label: "Channel" },
    { num: 3, label: "Deploy" },
  ];

  return (
    <div className="max-w-xl py-24 mx-auto">
      {/* Deposit warning */}
      {packages !== null && !hasPackage && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6">
          <div className="flex items-start gap-3">
            <svg
              className="w-5 h-5 text-amber-500 mt-0.5 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
              />
            </svg>
            <div>
              <h3 className="font-display font-semibold text-amber-800 mb-1">
                Deposit Required
              </h3>
              <p className="text-amber-700 text-sm mb-3">
                You need at least 1 instance package. Deposit $SPAWNCLAW tokens
                first.
              </p>
              <Link
                href="/dashboard/deposit"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-700 hover:text-amber-900 transition-colors"
              >
                Go to Deposit
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"
                  />
                </svg>
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        {/* Header */}
        <div className="mb-8">
          <h1 className="font-display font-bold text-2xl text-dark mb-5">
            New Instance
          </h1>

          {/* Step indicator */}
          <div className="flex items-center gap-2">
            {steps.map((s, idx) => (
              <div key={s.num} className="flex items-center gap-2 flex-1">
                <div className="flex items-center gap-2 flex-1">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                      step >= s.num
                        ? "bg-highlight text-white"
                        : "bg-light-gray text-muted"
                    }`}
                  >
                    {step > s.num ? (
                      <svg
                        className="w-3.5 h-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={3}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4.5 12.75l6 6 9-13.5"
                        />
                      </svg>
                    ) : (
                      s.num
                    )}
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${step >= s.num ? "text-dark" : "text-muted"}`}
                  >
                    {s.label}
                  </span>
                </div>
                {idx < steps.length - 1 && (
                  <div
                    className={`flex-1 h-px min-w-[20px] ${step > s.num ? "bg-highlight" : "bg-border"}`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-6">
            <p className="text-red-600 text-sm">{error}</p>
          </div>
        )}

        {/* Step content */}
        <div className="min-h-[300px]">
          {/* Step 1: AI Model */}
          {step === 1 && (
            <div>
              <h2 className="font-display font-semibold text-lg mb-1 text-dark">
                Choose AI Model
              </h2>
              <p className="text-muted text-sm mb-5">
                Select the AI model that will power your agent
              </p>

              {allModels.length === 0 ? (
                <div className="text-center py-8">
                  <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                  <p className="text-muted text-sm">
                    Loading available models...
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {allModels.map(({ id, providerId }) => {
                    const isSelected = formData.selectedModel === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            selectedModel: id,
                            aiProvider: providerId,
                          }));
                          setError("");
                        }}
                        className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border-2 transition-all text-left ${
                          isSelected
                            ? "border-highlight bg-highlight/5 shadow-sm"
                            : "border-border hover:border-muted bg-white"
                        }`}
                      >
                        <ModelIcon
                          modelId={id}
                          className={`w-5 h-5 shrink-0 ${isSelected ? "text-highlight" : "text-muted"}`}
                        />
                        <span
                          className={`text-sm font-medium whitespace-nowrap ${isSelected ? "text-dark" : "text-dark"}`}
                        >
                          {getModelName(id)}
                        </span>
                        {isSelected && (
                          <svg
                            className="w-4 h-4 text-highlight shrink-0"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={3}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M4.5 12.75l6 6 9-13.5"
                            />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Channel */}
          {step === 2 && (
            <div>
              <h2 className="font-display font-semibold text-lg mb-1 text-dark">
                Choose Channel
              </h2>
              <p className="text-muted text-sm mb-5">
                Select how you'll communicate with your AI agent
              </p>

              {channels.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted text-sm">No channels available.</p>
                </div>
              ) : (
                <div className="space-y-2 mb-6">
                  {channels.map((ch) => {
                    const icons: Record<string, string> = {
                      telegram: "✈",
                      whatsapp: "💬",
                      discord: "🎮",
                      slack: "💼",
                    };
                    const icon = ch.icon || icons[ch.id] || "💬";
                    const isEnabled =
                      ch.id === "telegram" ||
                      ch.id === "whatsapp" ||
                      ch.id === "slack";
                    const isDisabled = !isEnabled;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          if (!isDisabled) {
                            setFormData((prev) => ({
                              ...prev,
                              channel: ch.id,
                              channelConfig: {},
                            }));
                            setError("");
                          }
                        }}
                        disabled={isDisabled}
                        className={`w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left ${
                          formData.channel === ch.id
                            ? "border-highlight bg-highlight/5 shadow-sm"
                            : isDisabled
                              ? "border-border bg-light-gray opacity-60 cursor-not-allowed"
                              : "border-border hover:border-muted bg-white"
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0 ${
                            formData.channel === ch.id
                              ? "bg-highlight/10"
                              : isDisabled
                                ? "bg-light-gray"
                                : "bg-light-gray"
                          }`}
                        >
                          {icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-dark">{ch.name}</div>
                          <div className="text-xs text-muted flex items-center gap-1.5">
                            {ch.description && <span>{ch.description}</span>}
                            {isDisabled && (
                              <>
                                <span>·</span>
                                <span className="text-amber-600 font-medium">
                                  Coming soon
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            formData.channel === ch.id
                              ? "border-highlight bg-highlight"
                              : isDisabled
                                ? "border-border"
                                : "border-border"
                          }`}
                        >
                          {formData.channel === ch.id && (
                            <svg
                              className="w-3 h-3 text-white"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M4.5 12.75l6 6 9-13.5"
                              />
                            </svg>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Channel config fields */}
              {channelConfigSchema.length > 0 && (
                <div className="bg-light-gray rounded-xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-dark">
                    Configuration
                  </h3>
                  {channelConfigSchema.map((field) => (
                    <div key={field.key}>
                      <label className="text-xs text-muted block mb-1.5">
                        {field.label}
                      </label>
                      <div className="relative">
                        <input
                          type={
                            field.type === "password" &&
                            !showPasswords[field.key]
                              ? "password"
                              : "text"
                          }
                          value={formData.channelConfig[field.key] || ""}
                          onChange={(e) => {
                            setFormData((prev) => ({
                              ...prev,
                              channelConfig: {
                                ...prev.channelConfig,
                                [field.key]: e.target.value,
                              },
                            }));
                            setError("");
                          }}
                          placeholder={field.placeholder || ""}
                          className={`input w-full text-sm ${field.type === "password" ? "pr-10" : ""}`}
                        />
                        {field.type === "password" && (
                          <button
                            type="button"
                            onClick={() =>
                              setShowPasswords((prev) => ({
                                ...prev,
                                [field.key]: !prev[field.key],
                              }))
                            }
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-dark transition-colors"
                          >
                            {showPasswords[field.key] ? (
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
                                />
                              </svg>
                            ) : (
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                                />
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                />
                              </svg>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* WhatsApp QR Note */}
              {formData.channel === "whatsapp" && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
                  <div className="flex gap-3">
                    <svg
                      className="w-5 h-5 text-blue-600 shrink-0 mt-0.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    <div>
                      <h4 className="text-sm font-medium text-blue-900 mb-1">
                        QR Code Setup Required
                      </h4>
                      <p className="text-xs text-blue-700">
                        After creating the instance, you'll scan a QR code to
                        link WhatsApp. Go to instance details → WhatsApp tab to
                        generate the QR code.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Telegram Security Mode */}
              {formData.channel === "telegram" && (
                <div className="bg-white rounded-xl border border-border p-5 space-y-4 mt-6">
                  <div>
                    <h3 className="text-sm font-semibold text-dark mb-1">
                      Security Mode
                    </h3>
                    <p className="text-xs text-muted">
                      Choose how users can access your Telegram bot
                    </p>
                  </div>

                  <div className="space-y-3">
                    {/* Pairing Mode */}
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          telegramDmPolicy: "pairing",
                        }));
                      }}
                      className={`w-full text-left p-4 rounded-lg border-2 transition-all ${
                        formData.telegramDmPolicy === "pairing"
                          ? "border-highlight bg-highlight/5"
                          : "border-border hover:border-muted"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            formData.telegramDmPolicy === "pairing"
                              ? "border-highlight bg-highlight"
                              : "border-border"
                          }`}
                        >
                          {formData.telegramDmPolicy === "pairing" && (
                            <svg
                              className="w-3 h-3 text-white"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M4.5 12.75l6 6 9-13.5"
                              />
                            </svg>
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium text-dark">
                              Pairing Mode
                            </span>
                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 text-xs font-medium rounded">
                              Recommended
                            </span>
                          </div>
                          <p className="text-xs text-muted leading-relaxed">
                            Secure by default. Unknown users get a pairing code
                            that you must approve in the dashboard. Best for
                            personal use.
                          </p>
                        </div>
                      </div>
                    </button>

                    {/* Open Mode */}
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          telegramDmPolicy: "open",
                        }));
                      }}
                      className={`w-full text-left p-4 rounded-lg border-2 transition-all ${
                        formData.telegramDmPolicy === "open"
                          ? "border-highlight bg-highlight/5"
                          : "border-border hover:border-muted"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            formData.telegramDmPolicy === "open"
                              ? "border-highlight bg-highlight"
                              : "border-border"
                          }`}
                        >
                          {formData.telegramDmPolicy === "open" && (
                            <svg
                              className="w-3 h-3 text-white"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M4.5 12.75l6 6 9-13.5"
                              />
                            </svg>
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium text-dark">
                              Open Mode
                            </span>
                            <span className="px-2 py-0.5 bg-amber-50 text-amber-600 text-xs font-medium rounded">
                              Public
                            </span>
                          </div>
                          <p className="text-xs text-muted leading-relaxed">
                            Anyone can message your bot immediately without
                            approval. Use for public bots or demos.
                          </p>
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Confirm & Deploy */}
          {step === 3 && (
            <div>
              <h2 className="font-display font-semibold text-lg mb-1 text-dark">
                Review & Deploy
              </h2>
              <p className="text-muted text-sm mb-5">
                Verify your configuration before deploying
              </p>

              <div className="space-y-4">
                <div className="bg-light-gray rounded-xl p-5">
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted">AI Model</span>
                      <span className="font-medium text-dark">
                        {getModelName(formData.selectedModel)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted">Channel</span>
                      <span className="font-medium text-dark capitalize">
                        {formData.channel}
                      </span>
                    </div>
                    {formData.channel === "telegram" && (
                      <div className="flex items-center justify-between">
                        <span className="text-muted">Security Mode</span>
                        <span className="font-medium text-dark capitalize flex items-center gap-1.5">
                          {formData.telegramDmPolicy}
                          {formData.telegramDmPolicy === "pairing" ? (
                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 text-xs font-medium rounded">
                              Secure
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-amber-50 text-amber-600 text-xs font-medium rounded">
                              Public
                            </span>
                          )}
                        </span>
                      </div>
                    )}
                    <div className="border-t border-border" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted">Provider</span>
                      <span className="font-medium text-dark">
                        {getProviderLabel(formData.selectedModel)}
                      </span>
                    </div>
                    <div className="border-t border-border" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted">Channel</span>
                      <span className="font-medium text-dark capitalize">
                        {currentChannel?.name || formData.channel}
                      </span>
                    </div>
                    {Object.entries(formData.channelConfig).map(
                      ([key, value]) => (
                        <div key={key}>
                          <div className="border-t border-border" />
                          <div className="flex items-center justify-between pt-3">
                            <span className="text-muted capitalize">
                              {key.replace(/_/g, " ")}
                            </span>
                            <span className="font-mono text-xs text-dark">
                              {value.length > 16
                                ? value.slice(0, 10) + "..." + value.slice(-4)
                                : value}
                            </span>
                          </div>
                        </div>
                      ),
                    )}
                    <div className="border-t border-border" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted">Memory</span>
                      <span className="font-medium text-dark">1 GB</span>
                    </div>
                    <div className="border-t border-border" />
                    <div className="flex items-center justify-between">
                      <span className="text-muted">CPU</span>
                      <span className="font-medium text-dark">1 Core</span>
                    </div>
                  </div>
                </div>

                <div className="bg-highlight/5 border border-highlight/20 rounded-xl p-4 flex items-start gap-3">
                  <svg
                    className="w-5 h-5 text-highlight mt-0.5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18"
                    />
                  </svg>
                  <p className="text-sm text-dark">
                    Your AI agent will be ready in under 1 minute. You can
                    manage it from the dashboard after deployment.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8 pt-6 border-t border-border">
          {step > 1 ? (
            <button
              onClick={prevStep}
              disabled={loading}
              className="flex items-center gap-2 text-sm font-medium text-muted hover:text-dark transition-colors disabled:opacity-50"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
                />
              </svg>
              Back
            </button>
          ) : (
            <Link
              href="/dashboard"
              className="flex items-center gap-2 text-sm font-medium text-muted hover:text-dark transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
                />
              </svg>
              Cancel
            </Link>
          )}

          {step < 3 ? (
            <button
              onClick={nextStep}
              disabled={loading}
              className="px-6 py-2.5 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors disabled:opacity-50"
            >
              Continue
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={loading || !hasPackage}
              className="px-6 py-2.5 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors disabled:opacity-50 min-w-[140px] flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Deploying...
                </>
              ) : !hasPackage ? (
                "Deposit First"
              ) : (
                <>
                  Deploy Instance
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.59 14.37a6 6 0 01-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 006.16-12.12A14.98 14.98 0 009.631 8.41m5.96 5.96a14.926 14.926 0 01-5.841 2.58m-.119-8.54a6 6 0 00-7.381 5.84h4.8m2.581-5.84a14.927 14.927 0 00-2.58 5.84m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 01-2.448-2.448 14.9 14.9 0 01.06-.312m-2.24 2.39a4.493 4.493 0 00-1.757 4.306 4.493 4.493 0 004.306-1.758M16.5 9a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z"
                    />
                  </svg>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
