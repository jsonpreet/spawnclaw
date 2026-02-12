"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";

interface TelegramConfigData {
  instanceId: string;
  enabled: boolean;
  hasBotToken: boolean;
  dmPolicy: "open" | "pairing";
  groupPolicy: "open" | "allowlist";
  allowFrom: string[];
  streamMode: string;
}

interface TelegramConfigProps {
  instanceId: string;
  instanceStatus: string;
  onConfigChanged?: () => void;
}

export default function TelegramConfig({
  instanceId,
  instanceStatus,
  onConfigChanged,
}: TelegramConfigProps) {
  const [config, setConfig] = useState<TelegramConfigData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state
  const [botToken, setBotToken] = useState("");
  const [dmPolicy, setDmPolicy] = useState<"open" | "pairing">("pairing");
  const [groupPolicy, setGroupPolicy] = useState<"open" | "allowlist">(
    "allowlist",
  );
  const [allowFrom, setAllowFrom] = useState("");

  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<any>(null);

  const isRunning = instanceStatus === "running";

  const loadConfig = async () => {
    if (!isRunning) return;

    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.getTelegramConfig(instanceId);
      setConfig(data);
      setDmPolicy(data.dmPolicy || "pairing");
      setGroupPolicy(data.groupPolicy || "allowlist");
      setAllowFrom(data.allowFrom?.join(", ") || "");
    } catch (err) {
      console.error("Failed to load Telegram config:", err);
      setError(err instanceof Error ? err.message : "Failed to load config");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isRunning) {
      loadConfig();
    }
  }, [instanceId, instanceStatus]);

  const handleSave = () => {
    // Validate changes
    const changes: any = {};

    if (botToken.trim()) {
      changes.botToken = botToken.trim();
    }

    if (dmPolicy !== config?.dmPolicy) {
      changes.dmPolicy = dmPolicy;
    }

    if (groupPolicy !== config?.groupPolicy) {
      changes.groupPolicy = groupPolicy;
    }

    const allowFromArray = allowFrom
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const configAllowFrom = config?.allowFrom || [];
    const allowFromChanged =
      allowFromArray.length !== configAllowFrom.length ||
      allowFromArray.some((u) => !configAllowFrom.includes(u));

    if (allowFromChanged) {
      changes.allowFrom = allowFromArray;
    }

    if (Object.keys(changes).length === 0) {
      setError("No changes to save");
      return;
    }

    setPendingChanges(changes);
    setShowConfirmDialog(true);
  };

  const confirmSave = async () => {
    if (!pendingChanges) return;

    setShowConfirmDialog(false);
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await apiClient.reconfigureTelegram(
        instanceId,
        pendingChanges,
      );
      setSuccess(result.message);
      setBotToken("");
      onConfigChanged?.();
    } catch (err) {
      console.error("Failed to save Telegram config:", err);
      setError(err instanceof Error ? err.message : "Failed to save config");
    } finally {
      setSaving(false);
      setPendingChanges(null);
    }
  };

  const formatPolicy = (policy: string) => {
    switch (policy) {
      case "open":
        return "Open (anyone can message)";
      case "pairing":
        return "Pairing (requires approval)";
      case "allowlist":
        return "Allowlist (approved users only)";
      default:
        return policy;
    }
  };

  if (!isRunning) {
    return (
      <div className="card">
        <h2 className="font-display font-bold text-base text-dark mb-4">
          Telegram Configuration
        </h2>
        <div className="text-sm text-muted text-center py-8">
          Instance must be running to configure Telegram
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-base text-dark">
          Telegram Configuration
        </h2>
        <button
          onClick={loadConfig}
          disabled={loading}
          className="text-xs text-highlight hover:underline disabled:opacity-50 uppercase tracking-wider font-bold"
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-600">
          {success}
          {success.includes("restart") && (
            <div className="mt-2 font-bold">
              ⚠️ Please restart the instance to apply changes.
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8">
          <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <span className="text-sm text-muted">Loading config...</span>
        </div>
      ) : config ? (
        <div className="space-y-4">
          {/* Current Status */}
          <div className="bg-light-gray rounded-xl p-4">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-3">
              Current Status
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Enabled</span>
                <span
                  className={`font-medium ${
                    config.enabled ? "text-emerald-600" : "text-gray-400"
                  }`}
                >
                  {config.enabled ? "Yes" : "No"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Bot Token</span>
                <span
                  className={`font-medium ${
                    config.hasBotToken ? "text-emerald-600" : "text-red-500"
                  }`}
                >
                  {config.hasBotToken ? "Configured" : "Missing"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">DM Policy</span>
                <span className="font-medium text-dark">
                  {formatPolicy(config.dmPolicy)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Group Policy</span>
                <span className="font-medium text-dark">
                  {formatPolicy(config.groupPolicy)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Allowed Users</span>
                <span className="font-medium text-dark">
                  {config.allowFrom?.length || 0} users
                </span>
              </div>
            </div>
          </div>

          {/* Configuration Form */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider">
              Reconfigure
            </h3>

            <div>
              <label className="block text-xs font-medium text-dark mb-1.5">
                Bot Token (leave empty to keep current)
              </label>
              <input
                type="password"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder={
                  config.hasBotToken
                    ? "••••••••••••••••"
                    : "Enter new bot token..."
                }
                className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
              />
              <p className="text-xs text-muted mt-1">
                Get token from @BotFather on Telegram
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-dark mb-1.5">
                Direct Message Policy
              </label>
              <select
                value={dmPolicy}
                onChange={(e) =>
                  setDmPolicy(e.target.value as "open" | "pairing")
                }
                className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
              >
                <option value="pairing">
                  Pairing (recommended) - Requires approval
                </option>
                <option value="open">Open - Anyone can message</option>
              </select>
              <p className="text-xs text-muted mt-1">
                How to handle messages from unknown users
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-dark mb-1.5">
                Group Policy
              </label>
              <select
                value={groupPolicy}
                onChange={(e) =>
                  setGroupPolicy(e.target.value as "open" | "allowlist")
                }
                className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
              >
                <option value="allowlist">
                  Allowlist (recommended) - Approved users only
                </option>
                <option value="open">Open - Anyone can add to group</option>
              </select>
              <p className="text-xs text-muted mt-1">
                Who can add the bot to groups
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-dark mb-1.5">
                Allowed Users/Groups (comma-separated)
              </label>
              <textarea
                value={allowFrom}
                onChange={(e) => setAllowFrom(e.target.value)}
                placeholder="@username1, @username2, -1001234567890"
                className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none resize-none h-20"
              />
              <p className="text-xs text-muted mt-1">
                Telegram usernames (with @) or group chat IDs (with -)
              </p>
            </div>

            <button
              onClick={handleSave}
              disabled={saving}
              className="w-full btn-primary text-sm py-2.5 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>

          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
            <h3 className="font-medium text-blue-800 mb-2 text-sm">💡 Tips</h3>
            <ul className="text-xs text-blue-700 space-y-1">
              <li>• Bot must be added to groups before policy takes effect</li>
              <li>• Restart instance after changing bot token</li>
              <li>• Pairing mode requires approving users via dashboard</li>
            </ul>
          </div>
        </div>
      ) : (
        <div className="text-center py-8 text-muted">
          <p className="text-sm">No Telegram configuration found</p>
        </div>
      )}

      <ConfirmDialog
        open={showConfirmDialog}
        onClose={() => setShowConfirmDialog(false)}
        title="Save Telegram Changes"
        message={`Are you sure you want to save these changes? 

${Object.keys(pendingChanges || {}).join(", ")} will be updated.

You'll need to restart the instance for changes to take effect.`}
        onConfirm={confirmSave}
        confirmLabel="Save Changes"
        variant="default"
      />
    </div>
  );
}
