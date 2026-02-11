"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, Instance } from "@/lib/api";
import Link from "next/link";
import { useParams } from "next/navigation";
import ChannelSettings from "@/components/ChannelSettings";
import ConfirmDialog from "@/components/ConfirmDialog";

export default function InstanceDetails() {
  const params = useParams();
  const { address, isConnected } = useWallet();
  const [instance, setInstance] = useState<Instance | null>(null);
  const [logs, setLogs] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(false);
  const [stopping, setStopping] = useState(false);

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
    if (isConnected && address && params.id) {
      loadInstance();
      loadLogs();
      startStatusPolling();
    }
  }, [isConnected, address, params.id]);

  const loadInstance = async () => {
    try {
      setLoading(true);
      apiClient.setToken(address!);
      const data = await apiClient.getInstance(params.id as string);
      setInstance(data);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  };

  const loadLogs = async () => {
    try {
      apiClient.setToken(address!);
      const data = await apiClient.getInstanceLogs(params.id as string);
      if (data && data.logs) {
        setLogs(data.logs);
      } else if (typeof data === "string") {
        setLogs(data);
      }
    } catch (err) {
      console.error("Failed to load logs:", err);
    }
  };

  const startStatusPolling = () => {
    const poll = async () => {
      try {
        setStatusLoading(true);
        apiClient.setToken(address!);
        const statusData = await apiClient.getInstanceStatus(
          params.id as string,
        );
        setInstance((prev) =>
          prev ? { ...prev, status: statusData.status } : null,
        );

        if (
          statusData.status === "running" ||
          statusData.status === "stopped" ||
          statusData.status === "error"
        ) {
          return;
        }
        setTimeout(poll, 3000);
      } catch {
        // silently fail
      } finally {
        setStatusLoading(false);
      }
    };
    poll();
  };

  const stopInstance = async () => {
    setConfirmDialog({
      open: true,
      title: "Stop Instance",
      message: "Are you sure you want to stop this instance?",
      onConfirm: async () => {
        try {
          setStopping(true);
          await apiClient.stopInstance(params.id as string);
          await loadInstance();
        } catch (error) {
          setConfirmDialog({
            open: true,
            title: "Error",
            message: "Failed to stop instance: " + (error as Error).message,
            onConfirm: () => {},
            showCancel: false,
            confirmLabel: "OK",
          });
        } finally {
          setStopping(false);
        }
      },
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "running":
        return "bg-emerald-50 text-emerald-600 border-emerald-200";
      case "stopped":
        return "bg-gray-50 text-muted border-border";
      case "pending":
      case "initializing":
        return "bg-amber-50 text-amber-600 border-amber-200";
      case "error":
        return "bg-red-50 text-red-600 border-red-200";
      default:
        return "bg-gray-50 text-muted border-border";
    }
  };

  if (!isConnected) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!instance) {
    return (
      <div className="max-w-md mx-auto py-24 text-center">
        <div className="card py-12">
          <h2 className="font-display font-bold text-xl mb-3 text-dark">
            Instance Not Found
          </h2>
          <p className="text-muted text-sm mb-6">
            This instance doesn't exist or you don't have access.
          </p>
          <Link href="/dashboard" className="btn-primary">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const channelConfig = (instance as any).channelConfig || {};
  const selectedModels = (instance as any).selectedModels || [];

  return (
    <div>
      {/* Breadcrumb */}
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-dark transition-colors mb-5"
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
        Back to Instances
      </Link>

      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark capitalize mb-2">
            {instance.activator} Instance
          </h1>
          <div className="flex items-center gap-3">
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${getStatusBadge(instance.status)}`}
            >
              {instance.status}
            </span>
            {statusLoading && (
              <span className="text-xs text-muted flex items-center gap-1.5">
                <span className="w-3 h-3 border border-muted border-t-transparent rounded-full animate-spin" />
                Checking...
              </span>
            )}
          </div>
        </div>
        {instance.status === "running" && (
          <button
            onClick={stopInstance}
            disabled={stopping}
            className="px-4 py-2 bg-red-50 border border-red-200 text-red-600 rounded-lg text-sm font-medium hover:bg-red-100 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {stopping ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
                Stopping...
              </>
            ) : (
              <>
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
                    d="M5.25 7.5A2.25 2.25 0 017.5 5.25h9a2.25 2.25 0 012.25 2.25v9a2.25 2.25 0 01-2.25 2.25h-9a2.25 2.25 0 01-2.25-2.25v-9z"
                  />
                </svg>
                Stop Instance
              </>
            )}
          </button>
        )}
      </div>

      <div className="space-y-5">
        {/* Row 1: Details */}
        <div className="card">
          <h2 className="font-display font-bold text-base text-dark mb-4">
            Details
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-y-4 gap-x-12">
            {[
              { label: "Instance ID", value: instance.id, mono: true },
              { label: "Type", value: instance.activator, capitalize: true },
              { label: "Channel", value: instance.channel, capitalize: true },
              {
                label: "Created",
                value: instance.createdAt
                  ? new Date(instance.createdAt).toLocaleString()
                  : "Just now",
              },
            ].map((item) => (
              <div key={item.label} className="flex justify-between text-sm">
                <span className="text-muted shrink-0">{item.label}</span>
                <span
                  className={`text-dark text-right ml-4 break-all ${item.mono ? "font-mono text-xs" : ""} ${item.capitalize ? "capitalize" : ""}`}
                >
                  {item.value}
                </span>
              </div>
            ))}
            {selectedModels.length > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-muted shrink-0">AI Model</span>
                <span className="text-dark text-right ml-4">
                  {selectedModels.join(", ")}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Gateway & Resources */}
        <div className="grid lg:grid-cols-2 gap-5">
          {instance.gatewayEndpoint ? (
            <div className="card">
              <h2 className="font-display font-bold text-base text-dark mb-4">
                Gateway
              </h2>
              <div className="bg-light-gray rounded-xl p-4 mb-4">
                <div className="text-xs text-muted mb-1">Endpoint</div>
                <p className="font-mono text-xs text-dark break-all mb-3">
                  {instance.gatewayEndpoint}
                </p>
                <a
                  href={instance.gatewayEndpoint}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-highlight hover:bg-highlight-hover text-white rounded-lg text-sm font-bold transition-colors"
                >
                  Open Gateway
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
                      d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
                    />
                  </svg>
                </a>
              </div>
            </div>
          ) : (
            <div className="card flex items-center justify-center text-center py-10">
              <div>
                <h2 className="font-display font-bold text-base text-dark mb-2">
                  Gateway
                </h2>
                <p className="text-sm text-muted">
                  Gateway will be available once the instance is running.
                </p>
              </div>
            </div>
          )}

          <div className="card">
            <h2 className="font-display font-bold text-base text-dark mb-4">
              Resources
            </h2>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-1.5 text-sm">
                  <span className="text-muted">Memory</span>
                  <span className="text-dark font-medium">
                    {instance.memory || "1 GB"}
                  </span>
                </div>
                <div className="w-full bg-light-gray border border-border rounded-full h-2">
                  <div
                    className="bg-highlight h-2 rounded-full"
                    style={{ width: "45%" }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1.5 text-sm">
                  <span className="text-muted">CPU</span>
                  <span className="text-dark font-medium">
                    {instance.cpus || "1 Core"}
                  </span>
                </div>
                <div className="w-full bg-light-gray border border-border rounded-full h-2">
                  <div
                    className="bg-highlight/60 h-2 rounded-full"
                    style={{ width: "25%" }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: Logs (Full Width) */}
        <div id="logs" className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base text-dark">Logs</h2>
            <button
              onClick={loadLogs}
              className="text-[10px] text-highlight hover:underline uppercase tracking-wider font-bold"
            >
              Refresh
            </button>
          </div>
          <div className="bg-dark rounded-xl p-4 font-mono text-[10px] text-gray-300 h-80 overflow-y-auto whitespace-pre-wrap leading-relaxed border border-white/5">
            {logs || "No logs available yet..."}
          </div>
          <p className="text-[10px] text-muted mt-3">
            Logs are fetched from the compute provider. Latest 100 lines shown.
          </p>
        </div>

        {/* Row 4: Channel Config & Help */}
        <div className="grid lg:grid-cols-2 gap-5">
          <ChannelSettings
            instanceId={instance.id}
            channel={instance.channel}
            channelConfig={channelConfig}
            instanceStatus={instance.status}
            onUpdate={loadInstance}
          />

          <div className="card">
            <h2 className="font-display font-bold text-base text-dark mb-3">
              Help
            </h2>
            <p className="text-sm text-muted mb-3">
              Need help with your instance? Check the documentation.
            </p>
            <a
              href="https://docs.openclaw.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-highlight hover:text-highlight-hover transition-colors"
            >
              OpenClaw Docs
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
                />
              </svg>
            </a>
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
