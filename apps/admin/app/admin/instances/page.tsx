"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";
import CreateInstanceModal from "@/components/CreateInstanceModal";
import ConfirmDialog from "@/components/ConfirmDialog";
import { toast } from "sonner";

export default function InstancesPage() {
  const [instances, setInstances] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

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
  const [restartId, setRestartId] = useState<string | null>(null);
  const [logsId, setLogsId] = useState<string | null>(null);
  const [logsContent, setLogsContent] = useState<string>("");
  const [logsError, setLogsError] = useState<string | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [restartError, setRestartError] = useState<string | null>(null);
  const [restartSuccess, setRestartSuccess] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    loadInstances();
  }, []);

  const loadInstances = async () => {
    try {
      const data = await adminApi.getInstances();
      setInstances(data);
    } catch (err) {
      console.error("Failed to load instances:", err);
    } finally {
      setLoading(false);
    }
  };

  const stopInstance = async (id: string) => {
    setConfirmDialog({
      open: true,
      title: "Stop Instance",
      message: "Are you sure you want to stop this instance?",
      onConfirm: async () => {
        setActionId(id);
        try {
          await adminApi.stopInstance(id);
          toast.success("Instance stopped successfully");
          await loadInstances();
        } catch (err) {
          console.error("Failed to stop instance:", err);
          toast.error("Failed to stop instance: " + (err as Error).message);
        } finally {
          setActionId(null);
        }
      },
    });
  };

  const confirmDeleteInstance = async () => {
    if (!deleteId || typeof deleteId !== "string" || !deleteId.trim()) {
      toast.error("Invalid instance id.");
      return;
    }
    setDeleteError(null);
    setActionId(deleteId);
    try {
      await adminApi.deleteInstance(deleteId.trim());
      toast.success("Instance deleted successfully");
      setDeleteId(null);
      await loadInstances();
    } catch (err) {
      const msg = (err as Error).message;
      toast.error("Failed: " + msg);
      if (msg.includes("404") || msg.includes("Not found")) {
        setDeleteError(
          "Instance not found. Either it was already deleted, or the API server needs to be restarted with the latest code (so the Delete endpoint is available). Refresh the list, then try again.",
        );
      } else {
        setDeleteError("Failed: " + msg);
      }
    } finally {
      setActionId(null);
    }
  };

  const restartInstance = async () => {
    if (!restartId) return;
    setRestartError(null);
    setRestartSuccess(null);
    setActionId(restartId);
    try {
      const res = await (adminApi as any).request(
        `/api/admin/instances/${restartId}/restart`,
        { method: "POST" },
      );
      toast.success(res.message || "Restart signal sent.");
      setRestartSuccess(res.message || "Restart signal sent.");
      await loadInstances();
    } catch (err) {
      toast.error("Failed: " + (err as Error).message);
      setRestartError("Failed: " + (err as Error).message);
    } finally {
      setActionId(null);
    }
  };

  const viewLogs = async (id: string) => {
    setLogsId(id);
    setLogsLoading(true);
    setLogsError(null);
    setLogsContent("");
    setActionId(id);
    try {
      const data = await (adminApi as any).request(
        `/api/admin/instances/${id}/logs`,
      );
      // API returns { instanceId, logs } – show logs as plain text, not raw JSON
      let raw: string;
      if (typeof data === "string") {
        raw = data;
      } else if (data?.logs != null && typeof data.logs === "string") {
        raw = data.logs.replace(/\\n/g, "\n");
      } else if (data?.logs != null) {
        raw = JSON.stringify(data.logs, null, 2);
      } else {
        raw = JSON.stringify(data, null, 2);
      }
      setLogsContent(raw);
    } catch (err) {
      setLogsError("Failed to fetch logs: " + (err as Error).message);
    } finally {
      setLogsLoading(false);
      setActionId(null);
    }
  };

  // Prefer live status from spawn-agent so the UI shows real Docker state
  const displayStatus = (i: any) => i.live_status ?? i.status;

  const filtered = instances.filter((i) => {
    const status = displayStatus(i);
    const matchStatus = statusFilter === "all" || status === statusFilter;
    const matchSearch =
      search === "" ||
      i.id?.toLowerCase().includes(search.toLowerCase()) ||
      i.name?.toLowerCase().includes(search.toLowerCase()) ||
      i.wallet_address?.toLowerCase().includes(search.toLowerCase()) ||
      i.activator?.toLowerCase().includes(search.toLowerCase()) ||
      i.channel?.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  const statusDot = (s: string) => {
    switch (s) {
      case "running":
        return "bg-emerald-500";
      case "stopped":
        return "bg-gray-500";
      case "pending":
      case "initializing":
        return "bg-amber-500";
      case "error":
        return "bg-red-500";
      case "exited":
      case "dead":
        return "bg-red-400";
      default:
        return "bg-gray-500";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const running = instances.filter(
    (i) => displayStatus(i) === "running",
  ).length;
  const stopped = instances.filter(
    (i) => displayStatus(i) === "stopped",
  ).length;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark">
            Instances
          </h1>
          <p className="text-muted text-sm mt-1">
            {instances.length} total &middot; {running} running &middot;{" "}
            {stopped} stopped
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
        >
          + Create Instance
        </button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <input
          type="text"
          placeholder="Search by ID, name, wallet, activator..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted flex-1 max-w-sm focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
        />
        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="appearance-none bg-white border border-border rounded-xl px-4 py-3 pr-9 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight cursor-pointer"
          >
            <option value="all">All Status</option>
            <option value="running">Running</option>
            <option value="stopped">Stopped</option>
            <option value="exited">Exited</option>
            <option value="pending">Pending</option>
            <option value="error">Error</option>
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

      <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted text-xs uppercase tracking-wider">
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Activator</th>
              <th className="px-5 py-3">Channel</th>
              <th className="px-5 py-3">User</th>
              <th className="px-5 py-3">Provider</th>
              <th className="px-5 py-3">Created</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((inst) => (
              <tr
                key={inst.id}
                className="border-b border-border last:border-0 hover:bg-light-gray transition-colors"
              >
                <td className="px-5 py-3.5">
                  <span className="inline-flex items-center gap-1.5 text-xs text-dark">
                    <span
                      className={`w-2 h-2 rounded-full ${statusDot(displayStatus(inst))}`}
                    />
                    {displayStatus(inst)}
                  </span>
                  {(displayStatus(inst) === "exited" ||
                    displayStatus(inst) === "error") && (
                    <button
                      onClick={() => viewLogs(inst.id)}
                      className="block text-[10px] text-red-500 hover:text-red-700 underline mt-0.5"
                    >
                      view crash logs
                    </button>
                  )}
                </td>
                <td className="px-5 py-3.5 font-medium text-dark">
                  {inst.name || "-"}
                </td>
                <td className="px-5 py-3.5 font-medium text-dark">
                  {inst.activator}
                </td>
                <td className="px-5 py-3.5 text-muted">{inst.channel}</td>
                <td className="px-5 py-3.5">
                  <span className="font-mono text-xs text-muted">
                    {inst.wallet_address?.slice(0, 6)}...
                    {inst.wallet_address?.slice(-4)}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-muted text-xs">
                  {inst.provider_id || "-"}
                </td>
                <td className="px-5 py-3.5 text-muted text-xs">
                  {inst.created_at
                    ? new Date(inst.created_at).toLocaleDateString()
                    : "-"}
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => viewLogs(inst.id)}
                      disabled={actionId === inst.id}
                      className="text-xs px-2.5 py-1.5 rounded-md font-medium bg-light-gray text-dark hover:bg-border transition-colors disabled:opacity-50"
                    >
                      Logs
                    </button>
                    <button
                      onClick={() => setRestartId(inst.id)}
                      disabled={actionId === inst.id}
                      className="text-xs px-2.5 py-1.5 rounded-md font-medium bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 transition-colors disabled:opacity-50"
                    >
                      Restart
                    </button>
                    {displayStatus(inst) === "running" && (
                      <button
                        onClick={() => stopInstance(inst.id)}
                        disabled={actionId === inst.id}
                        className="text-xs px-2.5 py-1.5 rounded-md font-medium bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                      >
                        Stop
                      </button>
                    )}
                    <button
                      onClick={() => setDeleteId(inst.id)}
                      disabled={actionId === inst.id}
                      className="text-xs px-2.5 py-1.5 rounded-md font-medium bg-red-600/10 text-red-600 hover:bg-red-600/20 transition-colors disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-5 py-8 text-center text-muted">
                  {search || statusFilter !== "all"
                    ? "No instances match your filters."
                    : "No instances yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {logsId && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
          onClick={() => {
            setLogsId(null);
            setLogsError(null);
            setLogsContent("");
          }}
        >
          <div
            className="bg-white border border-border rounded-2xl w-full max-w-2xl max-h-[80vh] p-6 shadow-lg flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="font-display font-bold text-lg text-dark">
                  Instance Logs
                </h2>
                <p className="text-xs text-muted mt-1 break-all">
                  ID: {logsId}
                </p>
              </div>
            </div>
            <div className="flex-1 border border-border rounded-xl bg-light-gray/60 p-3 overflow-auto text-xs font-mono text-dark whitespace-pre-wrap">
              {logsLoading && (
                <div className="flex items-center justify-center py-8">
                  <div className="w-5 h-5 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
                </div>
              )}
              {!logsLoading && logsError && (
                <div className="text-red-600 whitespace-pre-wrap">
                  {logsError}
                </div>
              )}
              {!logsLoading && !logsError && logsContent && (
                <pre className="whitespace-pre-wrap break-all">
                  {logsContent}
                </pre>
              )}
              {!logsLoading && !logsError && !logsContent && (
                <span className="text-muted">No logs available.</span>
              )}
            </div>
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => {
                  setLogsId(null);
                  setLogsError(null);
                  setLogsContent("");
                }}
                className="px-4 py-2 text-sm text-muted hover:text-dark transition-all duration-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {restartId && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setRestartId(null);
            setRestartError(null);
            setRestartSuccess(null);
          }}
        >
          <div
            className="bg-white border border-border rounded-2xl w-full max-w-md p-6 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="font-display font-bold text-lg text-dark">
                  Restart this instance (Docker)?
                </h2>
                <p className="text-sm text-muted mt-1">
                  This will send a restart signal to the Docker instance. Any in
                  progress work inside the container may be interrupted.
                </p>
              </div>
            </div>
            {restartError && (
              <div className="mb-4 text-xs text-red-600 whitespace-pre-wrap bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {restartError}
              </div>
            )}
            {restartSuccess && (
              <div className="mb-4 text-xs text-emerald-700 whitespace-pre-wrap bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {restartSuccess}
              </div>
            )}
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setRestartId(null);
                  setRestartError(null);
                  setRestartSuccess(null);
                }}
                className="px-4 py-2 text-sm text-muted hover:text-dark transition-all duration-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  restartInstance();
                }}
                disabled={actionId === restartId}
                className="bg-amber-500 hover:bg-amber-600 text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
              >
                {actionId === restartId ? "Restarting..." : "OK"}
              </button>
            </div>
          </div>
        </div>
      )}
      {deleteId && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDeleteId(null);
            setDeleteError(null);
          }}
        >
          <div
            className="bg-white border border-border rounded-2xl w-full max-w-md p-6 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display font-bold text-lg text-dark mb-2">
              Delete this instance?
            </h2>
            <p className="text-sm text-muted mb-4">
              The container will be stopped and the instance removed from the
              database. The user will no longer see it. This cannot be undone.
            </p>
            {deleteError && (
              <div className="mb-4 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {deleteError}
              </div>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeleteId(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 text-sm text-muted hover:text-dark transition-all duration-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  confirmDeleteInstance();
                }}
                disabled={actionId === deleteId}
                className="bg-red-600 hover:bg-red-700 text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
              >
                {actionId === deleteId ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
      {showCreateModal && (
        <CreateInstanceModal
          onClose={() => setShowCreateModal(false)}
          onCreated={() => {
            setShowCreateModal(false);
            loadInstances();
          }}
        />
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
