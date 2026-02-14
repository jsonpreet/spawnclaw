"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, Instance } from "@/lib/api";
import Link from "next/link";
import ConfirmDialog from "@/components/ConfirmDialog";

export default function InstancesPage() {
  const { address, isConnected } = useWallet();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [availableInstances, setAvailableInstances] = useState<number | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [stoppingInstance, setStoppingInstance] = useState<string | null>(null);
  const [restartingInstance, setRestartingInstance] = useState<string | null>(
    null,
  );
  const [deletingInstance, setDeletingInstance] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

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

  const isMountedRef = useRef(true);
  const pollingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (pollingTimeoutRef.current) {
        clearTimeout(pollingTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      loadInstances();
      apiClient
        .getBalance()
        .then((d) => {
          if (isMountedRef.current) setAvailableInstances(d.packages);
        })
        .catch(() => {
          if (isMountedRef.current) setAvailableInstances(0);
        });
    }
  }, [isConnected, address]);

  const loadInstances = async () => {
    try {
      setLoading(true);
      apiClient.setToken(address!);
      const data = await apiClient.getInstances();

      if (!isMountedRef.current) return;

      setInstances(data);

      const pendingInstances = data
        .filter((i) => i.status === "pending" || i.status === "initializing")
        .map((i) => i.id);

      if (pendingInstances.length > 0) {
        pollInstances(pendingInstances);
      }
    } catch {
      // silently fail
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  };

  const pollInstances = useCallback(async (ids: string[]) => {
    if (ids.length === 0 || !isMountedRef.current) return;

    pollingTimeoutRef.current = setTimeout(async () => {
      if (!isMountedRef.current) return;

      try {
        await Promise.all(ids.map((id) => apiClient.getInstanceStatus(id)));
        const currentInstances = await apiClient.getInstances();

        if (!isMountedRef.current) return;

        setInstances(currentInstances);
        const stillPending = currentInstances
          .filter((i) => i.status === "pending" || i.status === "initializing")
          .map((i) => i.id);
        if (stillPending.length > 0) pollInstances(stillPending);
      } catch {
        // silently fail
      }
    }, 3000);
  }, []);

  const stopInstance = async (id: string) => {
    setConfirmDialog({
      open: true,
      title: "Stop Instance",
      message: "Are you sure you want to stop this instance?",
      onConfirm: async () => {
        try {
          setStoppingInstance(id);
          await apiClient.stopInstance(id);
          await loadInstances();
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
          setStoppingInstance(null);
        }
      },
    });
  };

  const restartInstance = async (id: string) => {
    setConfirmDialog({
      open: true,
      title: "Restart Instance",
      message: "Are you sure you want to restart this instance?",
      onConfirm: async () => {
        try {
          setRestartingInstance(id);
          await apiClient.restartInstance(id);
          await loadInstances();
        } catch (error) {
          setConfirmDialog({
            open: true,
            title: "Error",
            message: "Failed to restart instance: " + (error as Error).message,
            onConfirm: () => {},
            showCancel: false,
            confirmLabel: "OK",
          });
        } finally {
          setRestartingInstance(null);
        }
      },
    });
  };

  const deleteInstance = async (id: string) => {
    setConfirmDialog({
      open: true,
      title: "Delete Instance",
      message:
        "Are you sure you want to DELETE this instance? This will permanently remove it.",
      variant: "danger",
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          setDeletingInstance(id);
          await apiClient.deleteInstance(id);
          await loadInstances();
        } catch (error) {
          setConfirmDialog({
            open: true,
            title: "Error",
            message: "Failed to delete instance: " + (error as Error).message,
            onConfirm: () => {},
            showCancel: false,
            confirmLabel: "OK",
          });
        } finally {
          setDeletingInstance(null);
        }
      },
    });
  };

  const filteredInstances = instances.filter((instance) => {
    const matchesSearch =
      searchQuery === "" ||
      instance.activator.toLowerCase().includes(searchQuery.toLowerCase()) ||
      instance.channel.toLowerCase().includes(searchQuery.toLowerCase()) ||
      instance.id.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      statusFilter === "all" || instance.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const running = instances.filter((i) => i.status === "running").length;
  const stopped = instances.filter((i) => i.status === "stopped").length;
  const pending = instances.filter(
    (i) => i.status === "pending" || i.status === "initializing",
  ).length;

  const getStatusDot = (status: string) => {
    switch (status) {
      case "running":
        return "bg-emerald-500";
      case "stopped":
        return "bg-gray-300";
      case "pending":
      case "initializing":
        return "bg-amber-500 animate-pulse";
      case "error":
        return "bg-red-500";
      default:
        return "bg-gray-300";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "running":
        return "text-emerald-600";
      case "stopped":
        return "text-muted";
      case "pending":
      case "initializing":
        return "text-amber-600";
      case "error":
        return "text-red-600";
      default:
        return "text-muted";
    }
  };

  if (!isConnected) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-muted text-sm">Loading instances...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark">
            Instances
          </h1>
          <p className="text-muted text-sm mt-1">
            Manage your AI agent instances
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {availableInstances !== null && availableInstances < 1 && (
            <Link
              href="/dashboard/deposit"
              className="text-sm font-medium text-highlight hover:text-highlight-hover transition-colors"
            >
              Deposit tokens
            </Link>
          )}
          <Link
            href="/dashboard/create"
            className="px-4 py-2 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors flex items-center gap-2"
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
                d="M12 4.5v15m7.5-7.5h-15"
              />
            </svg>
            New Instance
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Running", value: running, color: "text-emerald-600" },
          { label: "Stopped", value: stopped, color: "text-muted" },
          { label: "Pending", value: pending, color: "text-amber-600" },
          { label: "Total", value: instances.length, color: "text-dark" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white border border-border rounded-xl p-4"
          >
            <div className="text-xs text-muted uppercase tracking-wider mb-1">
              {stat.label}
            </div>
            <div className={`text-2xl font-bold ${stat.color}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Instance list */}
      <div className="card">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-semibold text-base text-dark">
            All Instances
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <svg
                className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
                />
              </svg>
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-light-gray border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-highlight w-[160px]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-light-gray border border-border rounded-lg px-3 py-2 text-sm text-dark focus:outline-none focus:ring-1 focus:ring-highlight"
            >
              <option value="all">All</option>
              <option value="running">Running</option>
              <option value="stopped">Stopped</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>

        {instances.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-12 h-12 rounded-xl bg-highlight/10 flex items-center justify-center mx-auto mb-4">
              <svg
                className="w-6 h-6 text-highlight"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 4.5v15m7.5-7.5h-15"
                />
              </svg>
            </div>
            <h3 className="font-display font-semibold text-lg mb-2 text-dark">
              No instances yet
            </h3>
            <p className="text-muted text-sm mb-6 max-w-sm mx-auto">
              Create your first AI agent instance. Choose a model, configure a
              channel, and deploy in under a minute.
            </p>
            <Link
              href="/dashboard/create"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors"
            >
              Create First Instance
            </Link>
          </div>
        ) : filteredInstances.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted text-sm">
              No instances match your search.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border -mx-6">
            {filteredInstances.map((instance) => (
              <div
                key={instance.id}
                className="flex items-center justify-between py-3.5 px-6 hover:bg-light-gray transition-colors"
              >
                <Link
                  href={`/dashboard/instances/${instance.id}`}
                  className="flex items-center gap-3 flex-1 min-w-0"
                >
                  <div
                    className={`w-2 h-2 rounded-full shrink-0 ${getStatusDot(instance.status)}`}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-dark capitalize truncate">
                      {instance.name || instance.id.slice(0, 8)}
                    </div>
                    <div className="text-xs text-muted flex items-center gap-1.5">
                      {!instance.name && (
                        <>
                          <span className="capitalize">{instance.channel}</span>
                          <span>·</span>
                        </>
                      )}
                      <span className={getStatusLabel(instance.status)}>
                        {instance.status}
                      </span>
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-2 shrink-0 ml-4">
                  <span className="text-xs text-muted hidden sm:inline">
                    {instance.createdAt
                      ? new Date(instance.createdAt).toLocaleDateString()
                      : "Just now"}
                  </span>
                  <Link
                    href={`/dashboard/instances/${instance.id}`}
                    className="px-3 py-1.5 bg-light-gray border border-border text-dark rounded-lg text-xs font-medium hover:bg-border transition-colors"
                  >
                    View
                  </Link>

                  <Link
                    href={`/dashboard/instances/${instance.id}#logs`}
                    className="px-3 py-1.5 bg-highlight/10 border border-highlight/20 text-highlight rounded-lg text-xs font-medium hover:bg-highlight/20 transition-colors"
                  >
                    Logs
                  </Link>

                  {(instance.status === "running" ||
                    instance.status === "error" ||
                    instance.status === "exited") && (
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        restartInstance(instance.id);
                      }}
                      disabled={restartingInstance === instance.id}
                      className="px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-600 rounded-lg text-xs font-medium hover:bg-amber-100 transition-colors disabled:opacity-50"
                    >
                      {restartingInstance === instance.id ? "..." : "Restart"}
                    </button>
                  )}

                  {instance.status === "running" && (
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        stopInstance(instance.id);
                      }}
                      disabled={stoppingInstance === instance.id}
                      className="px-3 py-1.5 bg-gray-100 border border-border text-muted rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors disabled:opacity-50"
                    >
                      {stoppingInstance === instance.id ? "..." : "Stop"}
                    </button>
                  )}

                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      deleteInstance(instance.id);
                    }}
                    disabled={deletingInstance === instance.id}
                    className="px-3 py-1.5 bg-red-50 border border-red-200 text-red-600 rounded-lg text-xs font-medium hover:bg-red-100 transition-colors disabled:opacity-50"
                  >
                    {deletingInstance === instance.id ? "..." : "Delete"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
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
