"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient } from "@/lib/api";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Step = 1 | 2 | 3 | 4;

export default function CreateInstanceWizard() {
  const router = useRouter();
  const { address, isConnected } = useWallet();
  const [step, setStep] = useState<Step>(1);
  const [packages, setPackages] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [aiProviders, setAiProviders] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      apiClient
        .getBalance()
        .then((d) => setPackages(d.packages))
        .catch(() => setPackages(0));
    }
    // Fetch dynamic config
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
    activator: "general",
    channel: "",
    aiProvider: "",
    channelConfig: {} as Record<string, string>,
    selectedModels: [] as string[],
  });

  // Set defaults when providers/channels load
  useEffect(() => {
    if (aiProviders.length > 0 && !formData.aiProvider) {
      setFormData((prev) => ({ ...prev, aiProvider: aiProviders[0].id }));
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
  }[] = currentChannel ? JSON.parse(currentChannel.config_schema || "[]") : [];

  const currentAiProvider = aiProviders.find(
    (p) => p.id === formData.aiProvider,
  );
  const availableModels: string[] = currentAiProvider
    ? JSON.parse(currentAiProvider.models || "[]")
    : [];

  const validateStep = (currentStep: Step): boolean => {
    switch (currentStep) {
      case 1:
        return true;
      case 2:
        if (!formData.aiProvider) {
          setError("Please select an AI provider");
          return false;
        }
        return true;
      case 3:
        if (!formData.channel) {
          setError("Please select a channel");
          return false;
        }
        // Validate required channel config fields
        for (const field of channelConfigSchema) {
          if (!formData.channelConfig[field.key]) {
            setError(`Please enter ${field.label}`);
            return false;
          }
        }
        return true;
      case 4:
        return true;
      default:
        return false;
    }
  };

  const nextStep = () => {
    if (validateStep(step)) {
      setStep((prev) => (prev + 1) as Step);
    }
  };

  const prevStep = () => {
    if (step > 1) {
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

      const response = await apiClient.createInstance({
        activator: formData.activator,
        channel: formData.channel,
        channelConfig: formData.channelConfig,
        selectedModels: formData.selectedModels,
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
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="heading-display text-xl mb-3 text-dark">
            Connect Your Wallet
          </h2>
          <p className="text-muted mb-6">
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

  return (
    <div className="max-w-4xl mx-auto py-10 px-4">
      {packages !== null && !hasPackage && (
        <div className="card border-amber-500/30 bg-amber-500/10 mb-6">
          <h2 className="font-display font-semibold text-lg text-amber-400 mb-2">
            Deposit tokens first
          </h2>
          <p className="text-muted text-sm mb-4">
            You need at least 1 package to create an instance. Deposit tokens on
            the Deposit page, then return here.
          </p>
          <Link href="/dashboard/deposit" className="btn-primary">
            Go to Deposit
          </Link>
        </div>
      )}
      <div className="card">
        <div className="mb-8">
          <h1 className="heading-display text-2xl mb-4 text-dark">
            Create New Instance
          </h1>
          <div className="flex items-center gap-3">
            <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-accent transition-all duration-300 rounded-full"
                style={{ width: `${(step / 4) * 100}%` }}
              />
            </div>
            <span className="text-sm text-muted font-medium">
              Step {step} of 4
            </span>
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        <div className="min-h-96">
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg mb-3 text-dark">
                  Choose Activator
                </h2>
                <p className="text-muted mb-4 text-sm">
                  Select the type of AI agent you want to deploy
                </p>
                <div className="space-y-4">
                  <label
                    className={`card cursor-pointer ${formData.activator === "general" ? "border-primary" : "border-transparent"}`}
                  >
                    <input
                      type="radio"
                      name="activator"
                      value="general"
                      checked={formData.activator === "general"}
                      onChange={() =>
                        setFormData((prev) => ({
                          ...prev,
                          activator: "general",
                        }))
                      }
                      className="hidden"
                    />
                    <div>
                      <h3 className="text-xl font-bold mb-2">
                        🤖 General Purpose
                      </h3>
                      <p className="text-muted">
                        A versatile AI agent that can handle various tasks and
                        queries
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg mb-3 text-dark">
                  Select AI Provider
                </h2>
                <p className="text-muted mb-4">
                  Choose the AI model provider for your instance
                </p>
                {aiProviders.length === 0 ? (
                  <p className="text-muted text-sm">
                    No AI providers available. Contact support.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {aiProviders.map((provider, idx) => (
                      <label
                        key={provider.id}
                        className={`card cursor-pointer ${formData.aiProvider === provider.id ? "border-primary" : "border-transparent"}`}
                      >
                        <input
                          type="radio"
                          name="aiProvider"
                          value={provider.id}
                          checked={formData.aiProvider === provider.id}
                          onChange={() => {
                            const models = JSON.parse(provider.models || "[]");
                            setFormData((prev) => ({
                              ...prev,
                              aiProvider: provider.id,
                              selectedModels:
                                models.length > 0 ? [models[0]] : [],
                            }));
                            setError("");
                          }}
                          className="hidden"
                        />
                        <div className="text-center">
                          <div className="text-4xl mb-2">
                            {provider.icon || "🤖"}
                          </div>
                          <div className="font-semibold mb-1">
                            {provider.name}
                          </div>
                          {idx === 0 && (
                            <span className="text-xs bg-accent/20 text-accent px-2 py-1 rounded">
                              Recommended
                            </span>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                {/* Model selector */}
                {availableModels.length > 0 && (
                  <div className="mt-4">
                    <label className="block mb-2 text-sm font-semibold">
                      Select Model
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableModels.map((model) => (
                        <button
                          key={model}
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({
                              ...prev,
                              selectedModels: prev.selectedModels.includes(
                                model,
                              )
                                ? prev.selectedModels.filter((m) => m !== model)
                                : [...prev.selectedModels, model],
                            }));
                          }}
                          className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                            formData.selectedModels.includes(model)
                              ? "bg-accent text-white"
                              : "bg-gray-100 text-muted hover:bg-gray-200"
                          }`}
                        >
                          {model}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg mb-3 text-dark">
                  Choose Channel
                </h2>
                <p className="text-muted mb-4">
                  Select how you want to communicate with your AI agent
                </p>
                {channels.length === 0 ? (
                  <p className="text-muted text-sm">
                    No channels available. Contact support.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {channels.map((ch) => {
                      const icon =
                        ch.icon ||
                        (ch.id === "telegram"
                          ? "📱"
                          : ch.id === "whatsapp"
                            ? "💬"
                            : ch.id === "discord"
                              ? "🎮"
                              : ch.id === "slack"
                                ? "💼"
                                : "📡");
                      return (
                        <label
                          key={ch.id}
                          className={`card cursor-pointer ${formData.channel === ch.id ? "border-primary" : "border-transparent"}`}
                        >
                          <input
                            type="radio"
                            name="channel"
                            value={ch.id}
                            checked={formData.channel === ch.id}
                            onChange={() => {
                              setFormData((prev) => ({
                                ...prev,
                                channel: ch.id,
                                channelConfig: {},
                              }));
                              setError("");
                            }}
                            className="hidden"
                          />
                          <div>
                            <h3 className="text-xl font-bold mb-2">
                              {icon} {ch.name}
                            </h3>
                            {ch.description && (
                              <p className="text-muted">{ch.description}</p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Dynamic channel config fields */}
                {channelConfigSchema.length > 0 && (
                  <div className="card mt-4">
                    {channelConfigSchema.map((field) => (
                      <div key={field.key} className="mb-4 last:mb-0">
                        <label className="block mb-2 text-sm font-semibold">
                          {field.label}
                        </label>
                        <input
                          type={field.type === "password" ? "password" : "text"}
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
                          className="input w-full"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg mb-3 text-dark">
                  Confirm & Deploy
                </h2>
                <p className="text-muted mb-6">
                  Review your configuration before deploying
                </p>
              </div>

              <div className="space-y-4">
                <div className="card">
                  <h3 className="font-semibold mb-2">Configuration Summary</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted">Activator:</span>
                      <span className="capitalize">{formData.activator}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">AI Provider:</span>
                      <span>
                        {currentAiProvider?.name || formData.aiProvider}
                      </span>
                    </div>
                    {formData.selectedModels.length > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted">Models:</span>
                        <span>{formData.selectedModels.join(", ")}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted">Channel:</span>
                      <span>{currentChannel?.name || formData.channel}</span>
                    </div>
                    {Object.entries(formData.channelConfig).map(
                      ([key, value]) => (
                        <div key={key} className="flex justify-between">
                          <span className="text-muted">{key}:</span>
                          <span className="font-mono text-sm">
                            {value.length > 12
                              ? value.slice(0, 8) + "***"
                              : value}
                          </span>
                        </div>
                      ),
                    )}
                  </div>
                </div>

                <div className="card">
                  <h3 className="font-semibold mb-2">Resource Limits</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted">Memory:</span>
                      <span>1 GB</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">CPU:</span>
                      <span>1 Core</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-yellow-900/30 border border-yellow-700 rounded-lg p-4">
                <p className="text-sm">
                  <span className="font-bold">Note:</span> This will deploy a
                  new AI agent instance. Your instance will be created in under
                  1 minute.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-between mt-8 pt-6 border-t border-gray-800">
          {step > 1 ? (
            <button
              onClick={prevStep}
              className="btn-secondary"
              disabled={loading}
            >
              Previous
            </button>
          ) : (
            <Link href="/dashboard" className="btn-secondary">
              Cancel
            </Link>
          )}

          {step < 4 ? (
            <button
              onClick={nextStep}
              className="btn-primary"
              disabled={loading}
            >
              Next
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={loading || !hasPackage}
              className="btn-primary min-w-32"
            >
              {loading
                ? "Deploying..."
                : !hasPackage
                  ? "Deposit tokens first"
                  : "Deploy Instance"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
