"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, Instance } from "@/lib/api";
import { useDynamicContext } from "@dynamic-labs/sdk-react-core";
import ConfirmDialog from "@/components/ConfirmDialog";

export default function SettingsPage() {
  const { address, isConnected } = useWallet();
  const { primaryWallet, setShowDynamicUserProfile } = useDynamicContext();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [credits, setCredits] = useState<{
    credits: number;
    instanceCredits: number;
    storedCredits: number;
    monthlyFreeCredits: number;
    allocated: boolean;
    instanceCount: number;
    totalUsed: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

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
    if (isConnected && address) {
      apiClient.setToken(address);
      Promise.all([
        apiClient.getInstances().catch(() => []),
        apiClient.getCredits().catch(() => null),
      ]).then(([inst, cred]) => {
        setInstances(inst);
        setCredits(cred);
        setLoading(false);
      });
    } else {
      // Clear token and data when disconnected
      apiClient.clearToken();
      setInstances([]);
      setCredits(null);
    }
  }, [isConnected, address]);

  const copyAddress = () => {
    if (address) {
      navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const runningInstances = instances.filter((i) => i.status === "running");

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display font-bold text-2xl text-dark">Settings</h1>
        <p className="text-muted text-sm mt-1">
          Manage your account and instance settings
        </p>
      </div>

      <div className="space-y-6">
        {/* Account */}
        <div className="card">
          <h2 className="font-display font-bold text-base text-dark mb-1">
            Account
          </h2>
          <p className="text-xs text-muted mb-4">
            Your wallet and account information
          </p>

          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted block mb-1.5">
                Wallet Address
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-light-gray border border-border rounded-xl px-4 py-3 font-mono text-sm text-dark truncate">
                  {address}
                </div>
                <button
                  onClick={copyAddress}
                  className="shrink-0 p-3 bg-light-gray border border-border rounded-xl hover:bg-border transition-colors"
                  title="Copy address"
                >
                  {copied ? (
                    <svg
                      className="w-4 h-4 text-brand-green"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4.5 12.75l6 6 9-13.5"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-4 h-4 text-muted"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {credits && (
              <div>
                <label className="text-xs text-muted block mb-1.5">
                  AI Credits
                </label>
                <div className="bg-light-gray border border-border rounded-xl px-4 py-3 text-sm">
                  <span className="font-medium text-dark">
                    {credits.credits}
                  </span>
                  <span className="text-muted">
                    {" "}
                    / {credits.monthlyFreeCredits} monthly
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Embedded Wallet Security */}
        {primaryWallet?.connector?.isEmbeddedWallet && (
          <div className="card">
            <h2 className="font-display font-bold text-base text-dark mb-1">
              Wallet Security
            </h2>
            <p className="text-xs text-muted mb-4">
              Manage your embedded wallet security and export your private key
            </p>

            <div className="flex items-center justify-between bg-light-gray rounded-xl p-4">
              <div>
                <div className="text-sm font-medium text-dark">
                  Export Private Key
                </div>
                <div className="text-xs text-muted">
                  Reveal your private key or recovery phrase
                </div>
              </div>
              <button
                onClick={() => setShowDynamicUserProfile(true)}
                className="px-4 py-2 bg-white border border-border text-dark rounded-lg text-sm font-medium hover:bg-border transition-colors"
              >
                Reveal Key
              </button>
            </div>
          </div>
        )}

        {/* Active Instances */}
        <div className="card">
          <h2 className="font-display font-bold text-base text-dark mb-1">
            Active Instances
          </h2>
          <p className="text-xs text-muted mb-4">
            Channel configuration for your running instances
          </p>

          {runningInstances.length === 0 ? (
            <div className="bg-light-gray rounded-xl p-6 text-center">
              <p className="text-muted text-sm">No running instances</p>
            </div>
          ) : (
            <div className="space-y-3">
              {runningInstances.map((instance) => (
                <InstanceSettingsCard
                  key={instance.id}
                  instanceId={instance.id}
                />
              ))}
            </div>
          )}
        </div>

        {/* Danger Zone */}
        <div className="card border-red-200">
          <h2 className="font-display font-bold text-base text-red-600 mb-1">
            Danger Zone
          </h2>
          <p className="text-xs text-muted mb-4">
            Irreversible account actions
          </p>

          <div className="flex items-center justify-between bg-red-50 rounded-xl p-4">
            <div>
              <div className="text-sm font-medium text-dark">
                Disconnect Wallet
              </div>
              <div className="text-xs text-muted">
                Log out and clear session data
              </div>
            </div>
            <button
              onClick={() => {
                setConfirmDialog({
                  open: true,
                  title: "Disconnect Wallet",
                  message: "Are you sure you want to disconnect your wallet?",
                  variant: "danger",
                  confirmLabel: "Disconnect",
                  onConfirm: () => {
                    window.location.href = "/";
                  },
                });
              }}
              className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-lg text-sm font-medium hover:bg-red-50 transition-colors"
            >
              Disconnect
            </button>
          </div>
        </div>
      </div>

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

function InstanceSettingsCard({ instanceId }: { instanceId: string }) {
  const { address } = useWallet();
  const [instance, setInstance] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    apiClient.setToken(address!);
    apiClient
      .getInstance(instanceId)
      .then(setInstance)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [instanceId]);

  if (loading) {
    return (
      <div className="bg-light-gray rounded-xl p-4 animate-pulse">
        <div className="h-4 bg-border rounded w-1/3" />
      </div>
    );
  }

  if (!instance) return null;

  const channelConfig = instance.channelConfig || {};
  const selectedModels = instance.selectedModels || [];

  return (
    <div className="bg-light-gray rounded-xl overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-4 text-left"
      >
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
          <div>
            <div className="text-sm font-medium text-dark capitalize">
              {instance.channel} Instance
            </div>
            <div className="text-xs text-muted">
              ID: {instanceId.slice(0, 8)}...
            </div>
          </div>
        </div>
        <svg
          className={`w-4 h-4 text-muted transition-transform ${expanded ? "rotate-180" : ""}`}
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
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3">
          <div className="border-t border-border pt-3" />

          {selectedModels.length > 0 && (
            <div>
              <label className="text-xs text-muted block mb-1">AI Model</label>
              <div className="text-sm text-dark">
                {selectedModels.join(", ")}
              </div>
            </div>
          )}

          <div>
            <label className="text-xs text-muted block mb-1">Channel</label>
            <div className="text-sm text-dark capitalize">
              {instance.channel}
            </div>
          </div>

          {Object.entries(channelConfig).map(([key, value]) => (
            <div key={key}>
              <label className="text-xs text-muted block mb-1 capitalize">
                {key.replace(/_/g, " ")}
              </label>
              <div className="text-sm font-mono text-dark">
                {String(value).length > 20
                  ? String(value).slice(0, 12) + "..." + String(value).slice(-6)
                  : String(value)}
              </div>
            </div>
          ))}

          {instance.gatewayEndpoint && (
            <div>
              <label className="text-xs text-muted block mb-1">Gateway</label>
              <a
                href={instance.gatewayEndpoint}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-highlight hover:underline break-all"
              >
                {instance.gatewayEndpoint}
              </a>
            </div>
          )}

          <p className="text-xs text-muted mt-2 pt-2 border-t border-border">
            To update channel settings, stop and recreate the instance with new
            configuration.
          </p>
        </div>
      )}
    </div>
  );
}
