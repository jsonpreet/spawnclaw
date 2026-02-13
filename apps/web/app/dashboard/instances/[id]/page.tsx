"use client";

import { useState, useEffect, useRef } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, Instance } from "@/lib/api";
import Link from "next/link";
import { useParams } from "next/navigation";
import ChannelSettings from "@/components/ChannelSettings";
import ConfirmDialog from "@/components/ConfirmDialog";
import UsageActivity from "@/components/UsageActivity";
import ConfigEditor from "@/components/ConfigEditor";
import ModelSelector from "@/components/ModelSelector";
import TelegramConfig from "@/components/TelegramConfig";
import SkillsManager from "@/components/SkillsManager";

export default function InstanceDetails() {
  const params = useParams();
  const { address, isConnected } = useWallet();
  const [instance, setInstance] = useState<Instance | null>(null);
  const [logs, setLogs] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Cron state
  const [cronJobs, setCronJobs] = useState<any[]>([]);
  const [cronStatus, setCronStatus] = useState<any>(null);
  const [cronLoading, setCronLoading] = useState(false);
  const [cronError, setCronError] = useState<string | null>(null);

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

  // Auto-refresh logs every 5 seconds
  useEffect(() => {
    if (!isConnected || !address || !params.id || !autoRefresh) return;

    const fetchLogs = async () => {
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

    // Initial load
    fetchLogs();

    // Set up polling interval (5 seconds)
    const intervalId = setInterval(fetchLogs, 5000) as unknown as number;
    setRefreshInterval(intervalId);

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [isConnected, address, params.id, autoRefresh, isPaused]);

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (logsEndRef.current && !isPaused) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, isPaused]);

  useEffect(() => {
    if (isConnected && address && params.id) {
      loadInstance();
      startStatusPolling();
    }
  }, [isConnected, address, params.id]);

  useEffect(() => {
    if (instance?.status === "running") {
      loadCronJobs();
    }
  }, [instance?.status]);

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

  const loadCronJobs = async () => {
    if (!params.id || instance?.status !== "running") return;
    try {
      setCronLoading(true);
      setCronError(null);
      const [jobs, status] = await Promise.all([
        apiClient.getCronJobs(params.id as string),
        apiClient.getCronStatus(params.id as string),
      ]);
      setCronJobs(jobs || []);
      setCronStatus(status);
    } catch (err) {
      setCronError((err as Error).message);
    } finally {
      setCronLoading(false);
    }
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

  const restartInstance = async () => {
    setConfirmDialog({
      open: true,
      title: "Restart Instance",
      message:
        "Are you sure you want to restart this instance? It will be unavailable for about a minute.",
      onConfirm: async () => {
        try {
          await apiClient.restartInstance(params.id as string);
          loadInstance();
        } catch (error) {
          setConfirmDialog({
            open: true,
            title: "Error",
            message: "Failed to restart: " + (error as Error).message,
            onConfirm: () => {},
            showCancel: false,
            confirmLabel: "OK",
          });
        }
      },
    });
  };

  const deleteInstance = async () => {
    setConfirmDialog({
      open: true,
      title: "Delete Instance",
      message:
        "Are you sure you want to DELETE this instance? This action is permanent.",
      variant: "danger",
      confirmLabel: "Delete Forever",
      onConfirm: async () => {
        try {
          await apiClient.deleteInstance(params.id as string);
          window.location.href = "/dashboard";
        } catch (error) {
          setConfirmDialog({
            open: true,
            title: "Error",
            message: "Failed to delete: " + (error as Error).message,
            onConfirm: () => {},
            showCancel: false,
            confirmLabel: "OK",
          });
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
      </div>

      <div className="space-y-5">
        {/* Row 1 */}
        <div className="grid lg:grid-cols-2 gap-5">
          {/* Column 1: Details */}
          <div className="card">
            <h2 className="font-display font-bold text-base text-dark mb-4">
              Details
            </h2>
            <div className="space-y-3">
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
                <div
                  key={item.label}
                  className="flex items-start justify-between text-sm"
                >
                  <span className="text-muted shrink-0">{item.label}</span>
                  <span
                    className={`text-dark text-right ml-4 break-all ${item.mono ? "font-mono text-xs" : ""} ${item.capitalize ? "capitalize" : ""}`}
                  >
                    {item.value}
                  </span>
                </div>
              ))}
              {selectedModels.length > 0 ? (
                <div className="flex items-start justify-between text-sm">
                  <span className="text-muted shrink-0">AI Model</span>
                  <span className="text-dark text-right ml-4">
                    {selectedModels.join(", ")}
                  </span>
                </div>
              ) : (
                <div className="flex items-start justify-between text-sm">
                  <span className="text-muted shrink-0">AI Model</span>
                  <span className="text-muted text-right ml-4">
                    No model selected
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Column 2: Management & Resources (2 child columns) */}
          <div className="grid md:grid-cols-2 gap-5">
            {/* Quick Management Card */}
            <div className="card">
              <h2 className="font-display font-bold text-base text-dark mb-4">
                Management
              </h2>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-light-gray rounded-xl">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2 h-2 rounded-full ${instance.status === "running" ? "bg-emerald-500 animate-pulse" : "bg-gray-300"}`}
                    />
                    <span className="text-sm font-medium text-dark">
                      Agent Health
                    </span>
                  </div>
                  <span className="text-xs text-muted uppercase font-bold tracking-tight">
                    {instance.status === "running" ? "Healthy" : "Offline"}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={restartInstance}
                    className="flex flex-col items-center justify-center p-3 border border-border rounded-xl hover:bg-light-gray transition-colors group"
                  >
                    <svg
                      className="w-5 h-5 text-muted group-hover:text-highlight mb-1.5 transition-colors"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                      />
                    </svg>
                    <span className="text-[10px] font-bold text-dark uppercase tracking-tight">
                      Restart
                    </span>
                  </button>
                  <button
                    onClick={stopInstance}
                    disabled={instance.status !== "running" || stopping}
                    className="flex flex-col items-center justify-center p-3 border border-border rounded-xl hover:bg-red-50 hover:border-red-100 transition-colors group disabled:opacity-30 disabled:hover:bg-white disabled:hover:border-border"
                  >
                    <svg
                      className="w-5 h-5 text-muted group-hover:text-red-500 mb-1.5 transition-colors"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z"
                      />
                    </svg>
                    <span className="text-[10px] font-bold text-dark uppercase tracking-tight">
                      {stopping ? "..." : "Stop"}
                    </span>
                  </button>
                  <button
                    onClick={deleteInstance}
                    className="flex flex-col items-center justify-center p-3 border border-red-100 rounded-xl hover:bg-red-50 transition-colors group"
                  >
                    <svg
                      className="w-5 h-5 text-red-300 group-hover:text-red-500 mb-1.5 transition-colors"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                    <span className="text-[10px] font-bold text-red-600 uppercase tracking-tight">
                      Delete
                    </span>
                  </button>
                </div>
              </div>
            </div>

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
        </div>

        {/* Row 2 */}
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          {/* Column 1: Channel Config (full width) & Help */}
          <div className="space-y-5">
            <ChannelSettings
              instanceId={instance.id}
              channel={instance.channel}
              channelConfig={channelConfig}
              instanceStatus={instance.status}
              onUpdate={loadInstance}
            />

            {/* Help Card */}
            <div className="card">
              <h2 className="font-display font-bold text-base text-dark mb-3">
                Help & Docs
              </h2>
              <p className="text-xs text-muted mb-4 leading-relaxed">
                Learn how to extend your agent with tools or integrate with
                other platforms.
              </p>
              <div className="space-y-2">
                <a
                  href="https://docs.openclaw.ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 border border-border rounded-xl hover:border-highlight group transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <svg
                      className="w-4 h-4 text-highlight"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.723 5.754 18.25 7.5 18.25s3.332.473 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.25 18.247 18.723 16.5 18.25c-1.746 0-3.332.473-4.5 1.253"
                      />
                    </svg>
                    <span className="text-xs font-bold text-dark">
                      Documentation
                    </span>
                  </div>
                  <svg
                    className="w-3.5 h-3.5 text-muted group-hover:text-highlight"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                    />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Column 2: Live Logs */}
          <div id="logs" className="card flex flex-col h-full overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <h2 className="font-display font-bold text-base text-dark">
                  Live Logs
                </h2>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${autoRefresh && !isPaused ? "bg-emerald-500 animate-pulse" : "bg-gray-300"}`}
                    />
                    <span className="text-xs text-muted uppercase font-bold tracking-tight">
                      {autoRefresh && !isPaused ? "Live" : "Paused"}
                    </span>
                  </div>
                  {refreshInterval && (
                    <span className="text-xs text-muted">
                      Refreshing every <span className="font-mono">5s</span>
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsPaused(!isPaused)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-bold uppercase tracking-wider transition-colors ${
                    isPaused
                      ? "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                      : "bg-light-gray text-muted hover:bg-gray-200"
                  }`}
                  title={
                    isPaused ? "Resume auto-refresh" : "Pause auto-refresh"
                  }
                >
                  {isPaused ? (
                    <span className="flex items-center gap-1">
                      <svg
                        className="w-3 h-3"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M8 5v14l11-7V5H8z" />
                      </svg>
                      Resume
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <svg
                        className="w-3 h-3"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                      </svg>
                      Pause
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setAutoRefresh(!autoRefresh)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-bold uppercase tracking-wider transition-colors ${
                    autoRefresh
                      ? "bg-highlight text-white hover:bg-highlight-hover"
                      : "bg-light-gray text-muted hover:bg-gray-200"
                  }`}
                  title={
                    autoRefresh ? "Disable auto-refresh" : "Enable auto-refresh"
                  }
                >
                  <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                  >
                    {autoRefresh ? (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    ) : (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13 10V3L4 14h7v7"
                      />
                    )}
                  </svg>
                </button>
              </div>
            </div>

            {/* Log stats bar */}
            <div className="flex items-center justify-between px-3 py-2 bg-light-gray rounded-t-lg border-b border-border">
              <div className="flex items-center gap-4 text-xs text-muted">
                <span>
                  Lines:{" "}
                  <span className="font-mono font-bold text-dark">
                    {logs ? logs.split("\n").length : 0}
                  </span>
                </span>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(logs);
                }}
                disabled={!logs}
                className="text-xs text-highlight hover:underline disabled:opacity-30 disabled:cursor-not-allowed uppercase tracking-wider font-bold"
                title="Copy all logs"
              >
                Copy All
              </button>
            </div>

            {/* Logs container with auto-scroll */}
            <div className="relative flex-1">
              <div
                ref={logsEndRef}
                className="bg-dark rounded-b-xl p-4 font-mono text-[11px] text-gray-300 overflow-y-auto whitespace-pre-wrap leading-relaxed border border-white/5 h-[500px] custom-scrollbar"
              >
                {logs ? (
                  logs
                ) : (
                  <div className="flex items-center justify-center h-full text-muted">
                    {instance.status === "running" ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
                        <span>Waiting for logs...</span>
                      </div>
                    ) : instance.status === "pending" ||
                      instance.status === "initializing" ? (
                      <span>Instance is starting...</span>
                    ) : (
                      <span>No logs available. Instance may be stopped.</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Footer bar */}
            <div className="mt-3 flex items-center justify-between px-3 py-2 bg-light-gray rounded-lg text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M13 16h-1v-4h-1m1-4v4h-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                Docker container logs from spawn-agent
              </span>
              <span>
                Auto-refresh:{" "}
                <span className="font-mono font-bold">
                  {autoRefresh && !isPaused ? "ON" : "OFF"}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Row 3: Usage & Credits */}
        <div id="usage" className="grid lg:grid-cols-3 gap-5">
          {/* Column 1: Usage Stats */}
          <div className="lg:col-span-1">
            <UsageActivity
              instanceId={instance.id}
              instanceStatus={instance.status}
            />
          </div>

          {/* Column 2: AI Model Selector */}
          <div className="lg:col-span-2">
            <div className="grid md:grid-cols-2 gap-5 h-full">
              <ModelSelector
                instanceId={instance.id}
                instanceStatus={instance.status}
                currentModel={
                  instance.selectedModels && instance.selectedModels.length > 0
                    ? instance.selectedModels[0]
                    : undefined
                }
              />
              <div className="card">
                <h2 className="font-display font-bold text-base text-dark mb-4">
                  Model Info
                </h2>
                <div className="space-y-3 text-sm text-muted">
                  <div className="bg-light-gray rounded-lg p-3">
                    <h3 className="font-medium text-dark mb-1">
                      Current Model
                    </h3>
                    <p>
                      {instance.selectedModels &&
                      instance.selectedModels.length > 0
                        ? instance.selectedModels[0]
                        : "Not set"}
                    </p>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <h3 className="font-medium text-amber-800 mb-1">
                      ⚠️ Important
                    </h3>
                    <p className="text-amber-700 text-xs">
                      After changing the model, you must restart the instance
                      for changes to take effect.
                    </p>
                  </div>
                  <div className="text-xs">
                    <p className="mb-1">Available models include:</p>
                    <ul className="list-disc list-inside space-y-0.5">
                      <li>GPT-4o - Fast and capable</li>
                      <li>Claude 3.5 Sonnet - Best instruction following</li>
                      <li>Gemini 1.5 Pro - Long context</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 3.5: Channels Configuration */}
        <div id="channels" className="grid lg:grid-cols-3 gap-5">
          {/* Column 1: Telegram Configuration */}
          <div className="lg:col-span-1">
            <TelegramConfig
              instanceId={instance.id}
              instanceStatus={instance.status}
              onConfigChanged={() => {
                // Refresh data when config changes
              }}
            />
          </div>

          {/* Column 2: Channel Info */}
          <div className="lg:col-span-2">
            <div className="card h-full">
              <h2 className="font-display font-bold text-base text-dark mb-4">
                Channel Management Guide
              </h2>
              <div className="space-y-4 text-sm text-muted">
                <div className="bg-light-gray rounded-xl p-4">
                  <h3 className="font-bold text-dark mb-2">Telegram</h3>
                  <ul className="space-y-1">
                    <li>• Bot Token: Get from @BotFather</li>
                    <li>• DM Policy: "Pairing" requires user approval</li>
                    <li>• Group Policy: Control who can add bot</li>
                    <li>• Restart after changing bot token</li>
                  </ul>
                </div>

                <div className="bg-light-gray rounded-xl p-4">
                  <h3 className="font-bold text-dark mb-2">WhatsApp</h3>
                  <ul className="space-y-1">
                    <li>• Click "Generate QR Code" to link</li>
                    <li>• Scan with WhatsApp (Settings → Linked Devices)</li>
                    <li>• Already linked? Use "Force Reconnect"</li>
                    <li>• Connection persists across restarts</li>
                  </ul>
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                  <h3 className="font-medium text-emerald-800 mb-1">
                    💡 Important
                  </h3>
                  <p className="text-xs text-emerald-700">
                    After changing Telegram bot token or WhatsApp settings, you
                    must restart the instance for changes to take effect.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 4: Skills Manager */}
        <div id="skills" className="grid lg:grid-cols-3 gap-5">
          {/* Column 1: Skills */}
          <div className="lg:col-span-1">
            <SkillsManager
              instanceId={instance.id}
              instanceStatus={instance.status}
            />
          </div>

          {/* Column 2: Skills Info */}
          <div className="lg:col-span-2">
            <div className="card h-full">
              <h2 className="font-display font-bold text-base text-dark mb-4">
                About Skills
              </h2>
              <div className="space-y-4 text-sm text-muted">
                <div className="bg-light-gray rounded-xl p-4">
                  <h3 className="font-bold text-dark mb-2">What are Skills?</h3>
                  <p className="text-xs">
                    Skills extend your AI agent with new capabilities. Each
                    skill adds specialized knowledge, tools, and integrations to
                    help your agent accomplish specific tasks.
                  </p>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-light-gray rounded-xl p-4">
                    <h3 className="font-bold text-dark mb-2">Popular Skills</h3>
                    <ul className="text-xs space-y-1">
                      <li>
                        • <strong>github</strong> - GitHub CLI integration
                      </li>
                      <li>
                        • <strong>weather</strong> - Weather forecasts
                      </li>
                      <li>
                        • <strong>notion</strong> - Notion workspace
                      </li>
                      <li>
                        • <strong>slack</strong> - Slack messaging
                      </li>
                      <li>
                        • <strong>coding-agent</strong> - Code assistance
                      </li>
                    </ul>
                  </div>

                  <div className="bg-light-gray rounded-xl p-4">
                    <h3 className="font-bold text-dark mb-2">Configuration</h3>
                    <ul className="text-xs space-y-1">
                      <li>• Some skills require API keys</li>
                      <li>• Configure via config editor</li>
                      <li>• Restart after enabling skills</li>
                      <li>• Skills are per-instance</li>
                    </ul>
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <h3 className="font-medium text-amber-800 mb-1">
                    Restart Required
                  </h3>
                  <p className="text-xs text-amber-700">
                    After enabling or disabling skills, you must restart the
                    instance for changes to take effect.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 5: Config File Editor */}
        <div id="config" className="grid lg:grid-cols-3 gap-5">
          {/* Column 1: Config Info */}
          <div className="lg:col-span-2">
            <ConfigEditor
              instanceId={instance.id}
              instanceStatus={instance.status}
            />
          </div>
          {/* Column 2: Config Directory Browser */}
          <div className="lg:col-span-1">
            <div className="card h-full">
              <h2 className="font-display font-bold text-base text-dark mb-4">
                Configuration Guide
              </h2>
              <div className="space-y-4 text-sm text-muted">
                <div className="bg-light-gray rounded-xl p-4">
                  <h3 className="font-bold text-dark mb-2">Important Files</h3>
                  <ul className="space-y-2">
                    <li className="flex items-start gap-2">
                      <code className="bg-white px-2 py-0.5 rounded text-xs shrink-0">
                        openclaw.json
                      </code>
                      <span>
                        Main configuration file. Contains model settings,
                        channel configs, and tool options.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <code className="bg-white px-2 py-0.5 rounded text-xs shrink-0">
                        workspace/IDENTITY.md
                      </code>
                      <span>
                        Bot identity and personality. Define how your bot
                        introduces itself.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <code className="bg-white px-2 py-0.5 rounded text-xs shrink-0">
                        workspace/SKILL.md
                      </code>
                      <span>
                        Bot skills and capabilities. Define what your bot can
                        do.
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <h3 className="font-bold text-amber-800 mb-2">Quick Tips</h3>
                  <ul className="space-y-1 text-amber-700">
                    <li>
                      • Web search is disabled by default (prevents spam links)
                    </li>
                    <li>
                      • Edit IDENTITY.md to change how your bot introduces
                      itself
                    </li>
                    <li>• Changes take effect after restarting the instance</li>
                    <li>• Always backup configs before making major changes</li>
                  </ul>
                </div>

                <div className="text-xs text-gray-400">
                  <p>
                    Note: Configuration files are stored in the container at{" "}
                    <code>~/.openclaw/</code>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 6: Cron Jobs */}
        <div id="cron" className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-1">
            <div className="card h-full">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display font-bold text-base text-dark">
                  Cron Jobs
                </h2>
                <button
                  onClick={loadCronJobs}
                  disabled={cronLoading || instance?.status !== "running"}
                  className="text-xs px-3 py-1.5 bg-light-gray border border-border rounded-lg text-muted hover:bg-gray-200 transition-colors disabled:opacity-50"
                >
                  {cronLoading ? "..." : "Refresh"}
                </button>
              </div>

              {instance?.status !== "running" ? (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <p className="text-xs text-amber-700">
                    Start the instance to view and manage cron jobs.
                  </p>
                </div>
              ) : cronError ? (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <p className="text-xs text-red-700">{cronError}</p>
                </div>
              ) : cronLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
                </div>
              ) : cronJobs.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-sm text-muted mb-2">
                    No cron jobs configured
                  </p>
                  <p className="text-xs text-muted">
                    Schedule automated tasks using cron expressions
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {cronJobs.map((job) => (
                    <div
                      key={job.id}
                      className="p-3 border border-border rounded-lg hover:bg-light-gray transition-colors"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-dark">
                          {job.name}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full ${
                            job.enabled
                              ? "bg-emerald-50 text-emerald-600"
                              : "bg-gray-100 text-muted"
                          }`}
                        >
                          {job.enabled ? "Active" : "Disabled"}
                        </span>
                      </div>
                      <div className="text-xs text-muted mb-2">
                        {job.schedule?.kind === "cron"
                          ? job.schedule.expr
                          : job.schedule?.kind === "every"
                            ? `Every ${job.schedule.everyMs / 60000}min`
                            : job.schedule?.kind === "at"
                              ? `At ${job.schedule.at}`
                              : "Unknown schedule"}
                      </div>
                      {job.state?.nextRunAtMs && (
                        <div className="text-xs text-muted">
                          Next:{" "}
                          {new Date(job.state.nextRunAtMs).toLocaleString()}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="card h-full">
              <h2 className="font-display font-bold text-base text-dark mb-4">
                About Cron Jobs
              </h2>
              <div className="space-y-4 text-sm text-muted">
                <div className="bg-light-gray rounded-xl p-4">
                  <h3 className="font-bold text-dark mb-2">
                    What are Cron Jobs?
                  </h3>
                  <p className="text-xs">
                    Cron jobs let you schedule automated tasks to run your agent
                    at specific times or intervals. Use them for recurring tasks
                    like daily summaries, periodic data fetches, or scheduled
                    updates.
                  </p>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-light-gray rounded-xl p-4">
                    <h3 className="font-bold text-dark mb-2">Schedule Types</h3>
                    <ul className="text-xs space-y-1">
                      <li>
                        • <strong>Cron</strong> - Unix cron expressions (e.g.{" "}
                        <code>0 9 * * *</code>)
                      </li>
                      <li>
                        • <strong>Interval</strong> - Every X minutes/hours
                      </li>
                      <li>
                        • <strong>One-time</strong> - Run once at specific time
                      </li>
                    </ul>
                  </div>

                  <div className="bg-light-gray rounded-xl p-4">
                    <h3 className="font-bold text-dark mb-2">Job Types</h3>
                    <ul className="text-xs space-y-1">
                      <li>
                        • <strong>System Event</strong> - Send events to agent
                      </li>
                      <li>
                        • <strong>Agent Message</strong> - Send messages to
                        agent
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <h3 className="font-medium text-amber-800 mb-1">Note</h3>
                  <p className="text-xs text-amber-700">
                    Cron jobs run on the gateway inside the container. Make sure
                    your instance is running to execute scheduled tasks.
                  </p>
                </div>
              </div>
            </div>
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
