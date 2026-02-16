"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";
import { toast } from "sonner";

interface SettingField {
  key: string;
  label: string;
  placeholder: string;
  type?: string;
  isBoolean?: boolean;
}

interface SettingGroup {
  label: string;
  description: string;
  fields: SettingField[];
}

const groups: SettingGroup[] = [
  {
    label: "x402 Payments (USDC)",
    description:
      "Enable x402 payment protocol for instant crypto payments. Uses USDC on Base/Solana.",
    fields: [
      {
        key: "X402_ENABLED",
        label: "Enable x402 Payments",
        placeholder: "true",
        isBoolean: true,
      },
      {
        key: "X402_PAY_TO",
        label: "Payment Treasury Address",
        placeholder: "0xYourWalletAddress",
      },
      {
        key: "X402_FACILITATOR_URL",
        label: "Facilitator URL",
        placeholder: "https://api.cdp.coinbase.com/platform/v2/x402",
      },
      {
        key: "X402_NETWORK",
        label: "Network (CAIP-2)",
        placeholder: "eip155:8453",
      },
    ],
  },
  {
    label: "OpenRouter",
    description:
      "Provisioning key for per-user AI usage tracking. Each instance auto-gets a $5/month spending limit. Get your key at openrouter.ai/settings/provisioning-keys",
    fields: [
      {
        key: "OPENROUTER_PROVISIONING_KEY",
        label: "Provisioning Key",
        placeholder: "sk-or-...",
        type: "password",
      },
    ],
  },
  {
    label: "RPC Endpoints",
    description: "Blockchain RPC endpoints for deposit verification.",
    fields: [
      {
        key: "BASE_RPC_URL",
        label: "Base RPC URL",
        placeholder: "https://mainnet.base.org",
      },
      {
        key: "SOLANA_RPC_URL",
        label: "Solana RPC URL",
        placeholder: "https://api.mainnet-beta.solana.com",
      },
    ],
  },
];

export default function SettingsPage() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await adminApi.getSettings();
      const defaults: Record<string, string> = {
        X402_FACILITATOR_URL: "https://api.cdp.coinbase.com/platform/v2/x402",
        X402_NETWORK: "eip155:8453",
      };
      setValues({ ...defaults, ...data });
    } catch (err) {
      console.error("Failed to load settings:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const saveAll = async () => {
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const entries = groups.flatMap((g) =>
        g.fields.map((f) => ({ key: f.key, value: values[f.key] || "" })),
      );
      await adminApi.updateSettings(entries);
      toast.success("Settings saved successfully");
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      toast.error((err as Error).message);
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const togglePasswordVisibility = (key: string) => {
    setShowPassword((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleBooleanChange = (key: string, value: boolean) => {
    setValues((prev) => ({ ...prev, [key]: value ? "true" : "false" }));
    setSaved(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark">
            Settings
          </h1>
          <p className="text-muted text-sm mt-1">
            Configure x402 payments, OpenRouter, and RPC endpoints. RPC
            endpoints.
          </p>
        </div>
        <button
          onClick={saveAll}
          disabled={saving}
          className="px-4 py-2 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save All"}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg p-3 mb-4">
          {error}
        </div>
      )}

      {saved && (
        <div className="bg-brand-green/10 border border-brand-green/20 text-brand-green text-sm rounded-lg p-3 mb-4">
          Settings saved successfully.
        </div>
      )}

      <div className="space-y-6">
        {groups.map((group) => (
          <div
            key={group.label}
            className="bg-white border border-border rounded-2xl p-6 shadow-sm"
          >
            <h2 className="font-display font-bold text-base text-dark mb-1">
              {group.label}
            </h2>
            <p className="text-xs text-muted mb-4">{group.description}</p>
            <div className="space-y-3">
              {group.fields.map((field) => (
                <div key={field.key}>
                  <label className="text-xs text-muted block mb-1">
                    {field.label}
                  </label>
                  {field.isBoolean ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleBooleanChange(
                          field.key,
                          values[field.key] !== "true",
                        )
                      }
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        values[field.key] === "true"
                          ? "bg-highlight"
                          : "bg-border"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          values[field.key] === "true"
                            ? "translate-x-6"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  ) : (
                    <div className="relative">
                      <input
                        type={
                          field.type === "password" && showPassword[field.key]
                            ? "text"
                            : field.type || "text"
                        }
                        value={values[field.key] || ""}
                        onChange={(e) =>
                          handleChange(field.key, e.target.value)
                        }
                        placeholder={field.placeholder}
                        className={`w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight ${
                          field.type === "password" ? "pr-12" : ""
                        }`}
                      />
                      {field.type === "password" && (
                        <button
                          type="button"
                          onClick={() => togglePasswordVisibility(field.key)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-dark transition-colors"
                          tabIndex={-1}
                        >
                          {showPassword[field.key] ? (
                            <svg
                              className="w-5 h-5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={1.5}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65M3 3l3.228 3.228m3.65 3.65l3.65 3.65"
                              />
                            </svg>
                          ) : (
                            <svg
                              className="w-5 h-5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={1.5}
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
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
