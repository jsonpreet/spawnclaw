"use client";

import { useState, useEffect, KeyboardEvent } from "react";
import { adminApi } from "@/lib/admin-api";
import ConfirmDialog from "@/components/ConfirmDialog";

interface AiProviderForm {
  id: string;
  name: string;
  type: string;
  api_key: string;
  icon: string;
  description: string;
  priority: number;
  models: string[];
}

const emptyForm: AiProviderForm = {
  id: "",
  name: "",
  type: "openrouter",
  api_key: "",
  icon: "",
  description: "",
  priority: 5,
  models: [],
};

export default function AiProvidersPage() {
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AiProviderForm>(emptyForm);
  const [modelInput, setModelInput] = useState("");
  const [fetchedModels, setFetchedModels] = useState<
    { id: string; name: string; context?: number; pricing?: any }[]
  >([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [selectedModelsSearch, setSelectedModelsSearch] = useState("");

  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    variant?: "default" | "danger";
    confirmLabel?: string;
    showCancel?: boolean;
  }>({
    open: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });

  useEffect(() => {
    loadProviders();
  }, []);

  useEffect(() => {
    if (success) {
      const t = setTimeout(() => setSuccess(""), 3000);
      return () => clearTimeout(t);
    }
  }, [success]);

  const loadProviders = async () => {
    try {
      const data = await adminApi.getAiProviders();
      setProviders(data);
    } catch (err) {
      console.error("Failed to load AI providers:", err);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setForm(emptyForm);
    setModelInput("");
    setFetchedModels([]);
    setModelSearch("");
    setEditingId(null);
    setError("");
    setShowApiKey(false);
    setShowModal(true);
  };

  const openEditModal = (p: any) => {
    setForm({
      id: p.id,
      name: p.name || "",
      type: p.type || "openrouter",
      api_key: p.api_key || "",
      icon: p.icon || "",
      description: p.description || "",
      priority: p.priority ?? 5,
      models: Array.isArray(p.models) ? p.models : [],
    });
    setModelInput("");
    setFetchedModels([]);
    setModelSearch("");
    setEditingId(p.id);
    setError("");
    setShowApiKey(false);
    setShowModal(true);
  };

  const fetchModelsFromProvider = async () => {
    if (!form.api_key) {
      setError("Enter an API key first to fetch models.");
      return;
    }
    if (!form.type) {
      setError(
        "Enter the provider type first (e.g. openrouter, openai, anthropic).",
      );
      return;
    }
    setFetchingModels(true);
    setError("");
    try {
      const result = await adminApi.fetchAiModels(form.type, form.api_key);
      setFetchedModels(result.models);
      if (result.models.length === 0) {
        setError("No models found for this provider.");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setFetchingModels(false);
    }
  };

  const toggleModel = (modelId: string) => {
    setForm((prev) => ({
      ...prev,
      models: prev.models.includes(modelId)
        ? prev.models.filter((m) => m !== modelId)
        : [...prev.models, modelId],
    }));
  };

  const selectAllFilteredModels = () => {
    const filtered = filteredFetchedModels.map((m) => m.id);
    setForm((prev) => ({
      ...prev,
      models: [...new Set([...prev.models, ...filtered])],
    }));
  };

  const deselectAllFilteredModels = () => {
    const filtered = new Set(filteredFetchedModels.map((m) => m.id));
    setForm((prev) => ({
      ...prev,
      models: prev.models.filter((m) => !filtered.has(m)),
    }));
  };

  const filteredFetchedModels = fetchedModels.filter(
    (m) =>
      !modelSearch ||
      m.name.toLowerCase().includes(modelSearch.toLowerCase()) ||
      m.id.toLowerCase().includes(modelSearch.toLowerCase()),
  );

  const filteredSelectedModels = form.models.filter(
    (m) =>
      !selectedModelsSearch ||
      m.toLowerCase().includes(selectedModelsSearch.toLowerCase()),
  );

  const addModel = (value: string) => {
    const trimmed = value.trim();
    if (trimmed && !form.models.includes(trimmed)) {
      setForm({ ...form, models: [...form.models, trimmed] });
    }
    setModelInput("");
  };

  const handleModelKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addModel(modelInput);
    }
    if (e.key === "Backspace" && modelInput === "" && form.models.length > 0) {
      setForm({ ...form, models: form.models.slice(0, -1) });
    }
  };

  const handleModelBlur = () => {
    if (modelInput.trim()) {
      addModel(modelInput);
    }
  };

  const removeModel = (model: string) => {
    setForm({ ...form, models: form.models.filter((m) => m !== model) });
  };

  const saveProvider = async () => {
    if (!form.id || !form.name) {
      setError("ID and name are required.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        name: form.name,
        type: form.type,
        api_key: form.api_key,
        icon: form.icon,
        description: form.description,
        priority: form.priority,
        models: form.models,
      };

      if (editingId) {
        await adminApi.updateAiProvider(editingId, payload);
        setSuccess("Provider updated successfully.");
      } else {
        await adminApi.createAiProvider({ id: form.id, ...payload });
        setSuccess("Provider created successfully.");
      }
      setShowModal(false);
      await loadProviders();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deleteProvider = async () => {
    if (!editingId) return;

    setConfirmDialog({
      open: true,
      title: "Delete AI Provider",
      message: `Are you sure you want to delete AI provider "${editingId}"? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Delete",
      onConfirm: async () => {
        setDeleting(true);
        setError("");
        try {
          await adminApi.deleteAiProvider(editingId);
          setShowModal(false);
          setSuccess("Provider deleted.");
          await loadProviders();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setDeleting(false);
        }
      },
    });
  };

  const toggleEnabled = async (p: any) => {
    try {
      await adminApi.toggleAiProvider(p.id, !p.enabled);
      await loadProviders();
    } catch (err) {
      setConfirmDialog({
        open: true,
        title: "Error",
        message: "Failed: " + (err as Error).message,
        onConfirm: () => {},
        showCancel: false,
        confirmLabel: "OK",
      });
    }
  };

  const maskKey = (key: string) => {
    if (!key) return "--";
    if (key.length <= 8) return "****";
    return key.slice(0, 4) + "****" + key.slice(-4);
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
            AI Providers
          </h1>
          <p className="text-muted text-sm mt-1">
            Manage AI model providers and API keys.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
        >
          + Add Provider
        </button>
      </div>

      {success && (
        <div className="bg-brand-green/10 text-brand-green text-sm rounded-xl p-3 mb-4">
          {success}
        </div>
      )}

      {/* Provider Cards */}
      {providers.length === 0 ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center shadow-sm">
          <p className="text-muted mb-4">No AI providers configured yet.</p>
          <button
            onClick={openAddModal}
            className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
          >
            Add Your First AI Provider
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {providers.map((p: any) => (
            <div
              key={p.id}
              className="bg-white border border-border rounded-2xl p-5 shadow-sm hover:border-highlight hover:shadow-md transition-all duration-300"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{p.icon || "🤖"}</span>
                  <div>
                    <h3 className="font-medium text-dark">{p.name}</h3>
                    <p className="text-xs text-muted font-mono">{p.id}</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleEnabled(p)}
                  className={`text-xs px-2.5 py-1 rounded-md font-medium transition-all duration-300 ${
                    p.enabled
                      ? "bg-brand-green/10 text-brand-green"
                      : "bg-gray-100 text-muted"
                  }`}
                >
                  {p.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>

              {p.description && (
                <p className="text-xs text-muted mb-3">{p.description}</p>
              )}

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs mb-4">
                <div className="text-muted">Type</div>
                <div className="text-dark">{p.type || "--"}</div>
                <div className="text-muted">Priority</div>
                <div className="text-dark">{p.priority ?? "--"}</div>
                <div className="text-muted">API Key</div>
                <div className="text-dark font-mono text-[11px]">
                  {maskKey(p.api_key)}
                </div>
                <div className="text-muted">Models</div>
                <div className="text-dark">
                  {Array.isArray(p.models) ? p.models.length : 0}
                </div>
              </div>

              {Array.isArray(p.models) && p.models.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-4">
                  {p.models.slice(0, 4).map((m: string) => (
                    <span
                      key={m}
                      className="bg-light-gray text-muted text-[10px] px-2 py-0.5 rounded-full"
                    >
                      {m}
                    </span>
                  ))}
                  {p.models.length > 4 && (
                    <span className="text-muted text-[10px] px-2 py-0.5">
                      +{p.models.length - 4} more
                    </span>
                  )}
                </div>
              )}

              <div className="flex gap-2 border-t border-border pt-3">
                <button
                  onClick={() => openEditModal(p)}
                  className="text-xs px-3 py-1.5 rounded-md text-muted hover:text-dark hover:bg-light-gray transition-all duration-300"
                >
                  Edit
                </button>
                <button
                  onClick={() => {
                    setConfirmDialog({
                      open: true,
                      title: "Delete AI Provider",
                      message: `Are you sure you want to delete AI provider "${p.id}"? This cannot be undone.`,
                      variant: "danger",
                      confirmLabel: "Delete",
                      onConfirm: () => {
                        adminApi
                          .deleteAiProvider(p.id)
                          .then(() => {
                            setSuccess("Provider deleted.");
                            loadProviders();
                          })
                          .catch((err) => {
                            setConfirmDialog({
                              open: true,
                              title: "Error",
                              message: "Failed: " + err.message,
                              onConfirm: () => {},
                              showCancel: false,
                              confirmLabel: "OK",
                            });
                          });
                      },
                    });
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-red-500 hover:bg-red-50 transition-all duration-300"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="font-display font-bold text-lg text-dark mb-4">
              {editingId ? "Edit AI Provider" : "Add AI Provider"}
            </h2>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3 mb-4">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">ID</label>
                  <input
                    type="text"
                    value={form.id}
                    onChange={(e) => setForm({ ...form, id: e.target.value })}
                    placeholder="openrouter"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="OpenRouter"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">Type</label>
                  <div className="relative">
                    <select
                      value={form.type}
                      onChange={(e) => {
                        const selectedType = e.target.value;
                        const providerDefaults: Record<
                          string,
                          { id: string; name: string; icon: string }
                        > = {
                          openrouter: {
                            id: "openrouter",
                            name: "OpenRouter",
                            icon: "🔄",
                          },
                          openai: { id: "openai", name: "OpenAI", icon: "🤖" },
                          anthropic: {
                            id: "anthropic",
                            name: "Anthropic",
                            icon: "🧠",
                          },
                          "z-ai": { id: "z-ai", name: "Z.ai", icon: "⚡" },
                        };

                        const defaults = providerDefaults[selectedType];
                        setForm((prev) => ({
                          ...prev,
                          type: selectedType,
                          ...(defaults
                            ? {
                                id: defaults.id,
                                name: defaults.name,
                                icon: defaults.icon,
                              }
                            : {}),
                        }));
                        setFetchedModels([]);
                      }}
                      className="appearance-none w-full bg-white border border-border rounded-xl px-4 py-3 pr-9 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight cursor-pointer transition-all duration-300"
                    >
                      <option value="openrouter">OpenRouter</option>
                      <option value="openai">OpenAI</option>
                      <option value="anthropic">Anthropic</option>
                      <option value="z-ai">Z.ai</option>
                    </select>
                    <svg
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19.5 8.25l-7.5 7.5-7.5-7.5"
                      />
                    </svg>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">Icon</label>
                  <input
                    type="text"
                    value={form.icon}
                    onChange={(e) => setForm({ ...form, icon: e.target.value })}
                    placeholder="🤖"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Unified AI gateway with 100+ models"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                />
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">API Key</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showApiKey ? "text" : "password"}
                      value={form.api_key}
                      onChange={(e) =>
                        setForm({ ...form, api_key: e.target.value })
                      }
                      placeholder="sk-or-xxxxxxxxxxxxxxxx"
                      className="w-full bg-white border border-border rounded-xl px-4 py-3 pr-10 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-dark transition-colors"
                    >
                      {showApiKey ? (
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={1.5}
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
                  </div>
                  <button
                    type="button"
                    onClick={fetchModelsFromProvider}
                    disabled={fetchingModels || !form.api_key}
                    className="px-4 py-3 bg-highlight hover:bg-highlight-hover text-white rounded-xl text-xs font-bold transition-all duration-300 whitespace-nowrap disabled:opacity-50"
                  >
                    {fetchingModels ? (
                      <span className="flex items-center gap-1.5">
                        <svg
                          className="w-3 h-3 animate-spin"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                          />
                        </svg>
                        Fetching...
                      </span>
                    ) : (
                      "Fetch Models"
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">
                  Priority
                </label>
                <input
                  type="number"
                  value={form.priority}
                  onChange={(e) =>
                    setForm({ ...form, priority: Number(e.target.value) })
                  }
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                />
              </div>

              {/* Models Section */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-muted">
                    Models ({form.models.length} selected)
                  </label>
                  {fetchedModels.length === 0 && (
                    <span className="text-[10px] text-muted">
                      Click &quot;Fetch Models&quot; to load available models
                    </span>
                  )}
                </div>

                {/* Selected models tags */}
                {form.models.length > 0 && (
                  <div className="mb-2">
                    {form.models.length > 5 && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-light-gray border border-border rounded-t-xl">
                        <svg
                          className="w-3.5 h-3.5 text-muted shrink-0"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
                          />
                        </svg>
                        <input
                          type="text"
                          value={selectedModelsSearch}
                          onChange={(e) =>
                            setSelectedModelsSearch(e.target.value)
                          }
                          placeholder="Search selected models..."
                          className="flex-1 bg-transparent text-xs text-dark placeholder:text-muted focus:outline-none"
                        />
                        <span className="text-[10px] text-muted">
                          {filteredSelectedModels.length} / {form.models.length}
                        </span>
                      </div>
                    )}
                    <div
                      className={`flex flex-wrap gap-1.5 ${form.models.length > 5 ? "p-2 border-x border-b border-border rounded-b-xl" : ""}`}
                    >
                      {filteredSelectedModels.map((model) => (
                        <span
                          key={model}
                          className="inline-flex items-center gap-1 bg-highlight/10 text-highlight text-xs px-2.5 py-1 rounded-full"
                        >
                          {model}
                          <button
                            type="button"
                            onClick={() => removeModel(model)}
                            className="text-highlight/50 hover:text-red-500 transition-colors ml-0.5"
                          >
                            <svg
                              className="w-3 h-3"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M6 18L18 6M6 6l12 12"
                              />
                            </svg>
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Fetched models dropdown/list */}
                {fetchedModels.length > 0 ? (
                  <div className="border border-border rounded-xl overflow-hidden">
                    <div className="flex items-center gap-2 px-3 py-2 bg-light-gray border-b border-border">
                      <svg
                        className="w-3.5 h-3.5 text-muted shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
                        />
                      </svg>
                      <input
                        type="text"
                        value={modelSearch}
                        onChange={(e) => setModelSearch(e.target.value)}
                        placeholder="Search models..."
                        className="flex-1 bg-transparent text-xs text-dark placeholder:text-muted focus:outline-none"
                      />
                      <span className="text-[10px] text-muted">
                        {filteredFetchedModels.length} / {fetchedModels.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-white">
                      <button
                        type="button"
                        onClick={selectAllFilteredModels}
                        className="text-[10px] text-highlight hover:underline"
                      >
                        Select all
                      </button>
                      <span className="text-muted text-[10px]">/</span>
                      <button
                        type="button"
                        onClick={deselectAllFilteredModels}
                        className="text-[10px] text-muted hover:underline"
                      >
                        Deselect all
                      </button>
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      {filteredFetchedModels.map((model) => {
                        const isSelected = form.models.includes(model.id);
                        return (
                          <label
                            key={model.id}
                            className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-light-gray transition-colors text-xs border-b border-border last:border-0 ${
                              isSelected ? "bg-highlight/5" : ""
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleModel(model.id)}
                              className="rounded border-border text-highlight focus:ring-highlight w-3.5 h-3.5 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-dark truncate">
                                {model.name || model.id}
                              </div>
                              {model.id !== model.name && (
                                <div className="text-[10px] text-muted truncate">
                                  {model.id}
                                </div>
                              )}
                            </div>
                            {model.context && (
                              <span className="text-[10px] text-muted whitespace-nowrap">
                                {(model.context / 1000).toFixed(0)}k ctx
                              </span>
                            )}
                          </label>
                        );
                      })}
                      {filteredFetchedModels.length === 0 && (
                        <div className="px-3 py-4 text-center text-xs text-muted">
                          No models match &quot;{modelSearch}&quot;
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Manual input fallback when models haven't been fetched */
                  <div className="bg-white border border-border rounded-xl px-3 py-2 focus-within:ring-2 focus-within:ring-highlight focus-within:border-highlight transition-all duration-300">
                    <input
                      type="text"
                      value={modelInput}
                      onChange={(e) => setModelInput(e.target.value)}
                      onKeyDown={handleModelKeyDown}
                      onBlur={handleModelBlur}
                      placeholder={
                        form.models.length === 0
                          ? "Type model name and press Enter or comma..."
                          : "Add another model..."
                      }
                      className="w-full bg-transparent text-sm text-dark placeholder:text-muted focus:outline-none py-1"
                    />
                  </div>
                )}
                {fetchedModels.length === 0 && (
                  <p className="text-[10px] text-muted mt-1">
                    Press Enter or comma to add manually, or use Fetch Models to
                    load from provider.
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between mt-6">
              <div>
                {editingId && (
                  <button
                    onClick={deleteProvider}
                    disabled={deleting}
                    className="text-xs px-3 py-1.5 rounded-md text-red-500 hover:bg-red-50 transition-all duration-300 disabled:opacity-50"
                  >
                    {deleting ? "Deleting..." : "Delete Provider"}
                  </button>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm text-muted hover:text-dark transition-all duration-300"
                >
                  Cancel
                </button>
                <button
                  onClick={saveProvider}
                  disabled={saving}
                  className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Add Provider"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        variant={confirmDialog.variant}
        confirmLabel={confirmDialog.confirmLabel}
        showCancel={confirmDialog.showCancel}
      />
    </div>
  );
}
