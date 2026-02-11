"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";
import ConfirmDialog from "@/components/ConfirmDialog";

// Channel presets based on OpenClaw channel requirements
const CHANNEL_PRESETS: Record<
  string,
  {
    name: string;
    icon: string;
    description: string;
    fields: {
      key: string;
      label: string;
      type: string;
      placeholder: string;
      help?: string;
    }[];
  }
> = {
  telegram: {
    name: "Telegram",
    icon: "📱",
    description: "Telegram bot integration via BotFather",
    fields: [
      {
        key: "TELEGRAM_BOT_TOKEN",
        label: "Bot Token",
        type: "password",
        placeholder: "e.g. 123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11",
        help: "Get from @BotFather on Telegram",
      },
    ],
  },
  discord: {
    name: "Discord",
    icon: "🎮",
    description: "Discord bot integration",
    fields: [
      {
        key: "DISCORD_BOT_TOKEN",
        label: "Bot Token",
        type: "password",
        placeholder: "Discord bot token",
        help: "Get from Discord Developer Portal",
      },
    ],
  },
  whatsapp: {
    name: "WhatsApp",
    icon: "💬",
    description: "WhatsApp via QR code authentication",
    fields: [
      {
        key: "phoneNumber",
        label: "Phone Number",
        type: "text",
        placeholder: "+15555550123",
        help: "Phone number for allowlist (QR auth happens at runtime)",
      },
    ],
  },
  slack: {
    name: "Slack",
    icon: "💼",
    description: "Slack app integration",
    fields: [
      {
        key: "botToken",
        label: "Bot Token",
        type: "password",
        placeholder: "xoxb-...",
        help: "Slack Bot User OAuth Token",
      },
      {
        key: "appToken",
        label: "App Token",
        type: "password",
        placeholder: "xapp-...",
        help: "Slack App-Level Token (Socket Mode)",
      },
    ],
  },
};

const CHANNEL_IDS = Object.keys(CHANNEL_PRESETS);

interface ChannelForm {
  id: string;
  name: string;
  icon: string;
  description: string;
  config_schema: {
    key: string;
    label: string;
    type: string;
    placeholder: string;
    help?: string;
  }[];
  global_config: Record<string, string>;
}

const emptyForm: ChannelForm = {
  id: "",
  name: "",
  icon: "",
  description: "",
  config_schema: [],
  global_config: {},
};

export default function ChannelsPage() {
  const [channels, setChannels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ChannelForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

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
    loadChannels();
  }, []);

  useEffect(() => {
    if (success) {
      const t = setTimeout(() => setSuccess(""), 3000);
      return () => clearTimeout(t);
    }
  }, [success]);

  const loadChannels = async () => {
    try {
      const data = await adminApi.getChannels();
      setChannels(data);
    } catch (err) {
      console.error("Failed to load channels:", err);
    } finally {
      setLoading(false);
    }
  };

  const existingChannelIds = channels.map((ch: any) => ch.id);
  const availableChannelIds = CHANNEL_IDS.filter(
    (id) => !existingChannelIds.includes(id),
  );

  const openAddModal = () => {
    const firstAvailable = availableChannelIds[0];
    if (firstAvailable) {
      const preset = CHANNEL_PRESETS[firstAvailable];
      setForm({
        id: firstAvailable,
        name: preset.name,
        icon: preset.icon,
        description: preset.description,
        config_schema: preset.fields,
        global_config: {},
      });
    } else {
      setForm(emptyForm);
    }
    setEditingId(null);
    setError("");
    setShowModal(true);
  };

  const openEditModal = (ch: any) => {
    const preset = CHANNEL_PRESETS[ch.id];
    setForm({
      id: ch.id,
      name: ch.name || preset?.name || "",
      icon: ch.icon || preset?.icon || "",
      description: ch.description || preset?.description || "",
      config_schema: preset
        ? preset.fields
        : Array.isArray(ch.config_schema)
          ? ch.config_schema
          : [],
      global_config:
        typeof ch.global_config === "object" && ch.global_config !== null
          ? ch.global_config
          : {},
    });
    setEditingId(ch.id);
    setError("");
    setShowModal(true);
  };

  const handleChannelSelect = (channelId: string) => {
    const preset = CHANNEL_PRESETS[channelId];
    if (preset) {
      setForm({
        id: channelId,
        name: preset.name,
        icon: preset.icon,
        description: preset.description,
        config_schema: preset.fields,
        global_config: {},
      });
    }
  };

  const saveChannel = async () => {
    if (!form.id || !form.name) {
      setError("Please select a channel type.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        name: form.name,
        icon: form.icon,
        description: form.description,
        config_schema: form.config_schema,
        global_config: form.global_config,
      };

      if (editingId) {
        await adminApi.updateChannel(editingId, payload);
        setSuccess("Channel updated successfully.");
      } else {
        await adminApi.createChannel({ id: form.id, ...payload });
        setSuccess("Channel created successfully.");
      }
      setShowModal(false);
      await loadChannels();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deleteChannel = async () => {
    if (!editingId) return;

    setConfirmDialog({
      open: true,
      title: "Delete Channel",
      message: `Are you sure you want to delete channel "${editingId}"? This cannot be undone.`,
      variant: "danger",
      confirmLabel: "Delete",
      onConfirm: async () => {
        setDeleting(true);
        setError("");
        try {
          await adminApi.deleteChannel(editingId);
          setShowModal(false);
          setSuccess("Channel deleted.");
          await loadChannels();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setDeleting(false);
        }
      },
    });
  };

  const toggleEnabled = async (ch: any) => {
    try {
      await adminApi.toggleChannel(ch.id, !ch.enabled);
      await loadChannels();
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
            Channels
          </h1>
          <p className="text-muted text-sm mt-1">
            Manage integration channels for user instances.
          </p>
        </div>
        <button
          onClick={openAddModal}
          disabled={availableChannelIds.length === 0}
          className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
        >
          + Add Channel
        </button>
      </div>

      {success && (
        <div className="bg-brand-green/10 text-brand-green text-sm rounded-xl p-3 mb-4">
          {success}
        </div>
      )}

      {channels.length === 0 ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center shadow-sm">
          <p className="text-muted mb-4">No channels configured yet.</p>
          <button
            onClick={openAddModal}
            className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
          >
            Add Your First Channel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {channels.map((ch: any) => {
            const preset = CHANNEL_PRESETS[ch.id];
            const schema = Array.isArray(ch.config_schema)
              ? ch.config_schema
              : (() => {
                  try {
                    return JSON.parse(ch.config_schema || "[]");
                  } catch {
                    return [];
                  }
                })();

            return (
              <div
                key={ch.id}
                className="bg-white border border-border rounded-2xl p-5 shadow-sm hover:border-highlight hover:shadow-md transition-all duration-300"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">
                      {ch.icon || preset?.icon || "📡"}
                    </span>
                    <div>
                      <h3 className="font-medium text-dark">{ch.name}</h3>
                      <p className="text-xs text-muted font-mono">{ch.id}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleEnabled(ch)}
                    className={`text-xs px-2.5 py-1 rounded-md font-medium transition-all duration-300 ${
                      ch.enabled
                        ? "bg-brand-green/10 text-brand-green"
                        : "bg-gray-100 text-muted"
                    }`}
                  >
                    {ch.enabled ? "Enabled" : "Disabled"}
                  </button>
                </div>

                {ch.description && (
                  <p className="text-xs text-muted mb-3">{ch.description}</p>
                )}

                {schema.length > 0 && (
                  <div className="text-xs text-muted mb-3">
                    <span className="font-medium text-dark">User fields: </span>
                    {schema.map((f: any) => f.label || f.key).join(", ")}
                  </div>
                )}

                <div className="flex gap-2 border-t border-border pt-3">
                  <button
                    onClick={() => openEditModal(ch)}
                    className="text-xs px-3 py-1.5 rounded-md text-muted hover:text-dark hover:bg-light-gray transition-all duration-300"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => {
                      setConfirmDialog({
                        open: true,
                        title: "Delete Channel",
                        message: `Are you sure you want to delete channel "${ch.id}"? This cannot be undone.`,
                        variant: "danger",
                        confirmLabel: "Delete",
                        onConfirm: () => {
                          adminApi
                            .deleteChannel(ch.id)
                            .then(() => {
                              setSuccess("Channel deleted.");
                              loadChannels();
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
            );
          })}
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="font-display font-bold text-lg text-dark mb-4">
              {editingId ? "Edit Channel" : "Add Channel"}
            </h2>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3 mb-4">
                {error}
              </div>
            )}

            <div className="space-y-4">
              {/* Channel Type Dropdown */}
              <div>
                <label className="text-xs text-muted block mb-1">
                  Channel Type
                </label>
                <div className="relative">
                  <select
                    value={form.id}
                    onChange={(e) => handleChannelSelect(e.target.value)}
                    disabled={!!editingId}
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300 disabled:opacity-50 appearance-none"
                  >
                    <option value="">Select a channel...</option>
                    {(editingId ? CHANNEL_IDS : availableChannelIds).map(
                      (id) => (
                        <option key={id} value={id}>
                          {CHANNEL_PRESETS[id].icon} {CHANNEL_PRESETS[id].name}
                        </option>
                      ),
                    )}
                  </select>
                  <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                    <svg
                      className="w-4 h-4 text-muted"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </div>
                </div>
              </div>

              {/* Channel info card */}
              {form.id && CHANNEL_PRESETS[form.id] && (
                <div className="bg-light-gray rounded-xl p-4">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-3xl">{form.icon}</span>
                    <div>
                      <h3 className="font-semibold text-dark">{form.name}</h3>
                      <p className="text-xs text-muted">{form.description}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* User Config Fields */}
              {form.id && form.config_schema.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-dark mb-2 uppercase tracking-wider">
                    User-Provided Fields
                  </h3>
                  <p className="text-xs text-muted mb-3">
                    These fields will be shown to users when creating an
                    instance with this channel.
                  </p>
                  <div className="space-y-2">
                    {form.config_schema.map((field, idx) => (
                      <div key={idx} className="bg-light-gray rounded-xl p-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-sm font-medium text-dark">
                              {field.label}
                            </span>
                            <span className="text-xs text-muted ml-2 font-mono">
                              ({field.key})
                            </span>
                          </div>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              field.type === "password"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {field.type}
                          </span>
                        </div>
                        {field.help && (
                          <p className="text-xs text-muted mt-1">
                            {field.help}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom name/description override */}
              <div className="border-t border-border pt-3">
                <h3 className="text-xs font-semibold text-dark mb-2 uppercase tracking-wider">
                  Customize (Optional)
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted block mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) =>
                        setForm({ ...form, name: e.target.value })
                      }
                      className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted block mb-1">
                      Icon
                    </label>
                    <input
                      type="text"
                      value={form.icon}
                      onChange={(e) =>
                        setForm({ ...form, icon: e.target.value })
                      }
                      className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="text-xs text-muted block mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between mt-6">
              <div>
                {editingId && (
                  <button
                    onClick={deleteChannel}
                    disabled={deleting}
                    className="text-xs px-3 py-1.5 rounded-md text-red-500 hover:bg-red-50 transition-all duration-300 disabled:opacity-50"
                  >
                    {deleting ? "Deleting..." : "Delete Channel"}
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
                  onClick={saveChannel}
                  disabled={saving || !form.id}
                  className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Add Channel"}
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
