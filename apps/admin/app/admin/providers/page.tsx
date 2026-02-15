"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { adminApi } from "@/lib/admin-api";
import ProvisioningModal from "@/components/ProvisioningModal";
import MetricsModal from "@/components/MetricsModal";
import ConfirmDialog from "@/components/ConfirmDialog";
import { goeyToast as toast } from "goey-toast";

interface ProviderForm {
  id: string;
  name: string;
  vpsIp: string;
  secret: string;
  region: string;
  maxInstances: number;
  priority: number;
}

const emptyForm: ProviderForm = {
  id: "",
  name: "",
  vpsIp: "",
  secret: "",
  region: "default",
  maxInstances: 50,
  priority: 5,
};

export default function ProvidersPage() {
  const router = useRouter();
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProviderForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [provisioningId, setProvisioningId] = useState<string | null>(null);
  const [metricsProviderId, setMetricsProviderId] = useState<string | null>(
    null,
  );
  const [provisionAfterAdd, setProvisionAfterAdd] = useState(true);
  // SSH fields for inline provisioning
  const [sshPort, setSshPort] = useState("22");
  const [sshUsername, setSshUsername] = useState("root");
  const [sshAuthMethod, setSshAuthMethod] = useState<"password" | "key">(
    "password",
  );
  const [sshPassword, setSshPassword] = useState("");
  const [sshPrivateKey, setSshPrivateKey] = useState("");
  const [repoUrl, setRepoUrl] = useState(
    "https://github.com/jsonpreet/spawnclaw.git",
  );
  const [githubToken, setGithubToken] = useState("");
  const [showSshPassword, setShowSshPassword] = useState(false);
  const [showGithubToken, setShowGithubToken] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: "default" | "danger";
    showCancel: boolean;
    onConfirm: () => void;
    loading?: boolean;
  }>({
    open: false,
    title: "",
    message: "",
    showCancel: true,
    onConfirm: () => {},
  });

  const closeDialog = () => setDialog((d) => ({ ...d, open: false }));

  useEffect(() => {
    loadProviders();
  }, []);

  const loadProviders = async () => {
    try {
      const data = await adminApi.getProviders();
      setProviders(data);
    } catch (err) {
      console.error("Failed to load providers:", err);
    } finally {
      setLoading(false);
    }
  };

  const openAddForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
    setProvisionAfterAdd(true);
    setSshPort("22");
    setSshUsername("root");
    setSshAuthMethod("password");
    setSshPassword("");
    setSshPrivateKey("");
    setRepoUrl("https://github.com/jsonpreet/spawnclaw.git");
    setGithubToken("");
    setShowForm(true);
  };

  const openEditForm = (p: any) => {
    // Extract IP from URL for editing
    let vpsIp = "";
    try {
      const u = new URL(p.url);
      vpsIp = u.hostname;
    } catch {
      vpsIp = p.url || "";
    }
    setForm({
      id: p.id,
      name: p.name,
      vpsIp,
      secret: "",
      region: p.region || "default",
      maxInstances: p.max_instances || 50,
      priority: p.priority || 5,
    });
    setEditingId(p.id);
    setError("");
    setProvisionAfterAdd(false);
    setShowForm(true);
  };

  const saveProvider = async () => {
    if (!form.id || !form.name || !form.vpsIp || (!editingId && !form.secret)) {
      setError(
        editingId
          ? "ID, name, and VPS IP are required."
          : "ID, name, VPS IP, and secret are required.",
      );
      return;
    }
    if (provisionAfterAdd && !editingId) {
      if (sshAuthMethod === "password" && !sshPassword) {
        setError("SSH password is required for provisioning.");
        return;
      }
      if (sshAuthMethod === "key" && !sshPrivateKey) {
        setError("SSH private key is required for provisioning.");
        return;
      }
    }

    setSaving(true);
    setError("");
    try {
      const url = `http://${form.vpsIp}:4000`;
      if (editingId) {
        const updateData: any = {
          name: form.name,
          url,
          region: form.region,
          maxInstances: form.maxInstances,
          priority: form.priority,
        };
        if (form.secret) updateData.secret = form.secret;
        await adminApi.updateProvider(editingId, updateData);
        toast.success("Server updated successfully");
        setShowForm(false);
        await loadProviders();
      } else {
        await adminApi.createProvider({
          ...form,
          url,
        });
        toast.success("Server added successfully");
        setShowForm(false);
        await loadProviders();

        // Auto-open provisioning if checked
        if (provisionAfterAdd) {
          // Small delay to let state update
          setTimeout(() => setProvisioningId(form.id), 100);
        }
      }
    } catch (err) {
      toast.error((err as Error).message);
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deleteProvider = (id: string) => {
    setDialog({
      open: true,
      title: "Delete provider",
      message: `Delete provider "${id}"? This cannot be undone.`,
      confirmLabel: "Delete",
      variant: "danger",
      showCancel: true,
      onConfirm: () => {
        (async () => {
          try {
            await adminApi.deleteProvider(id);
            toast.success("Provider deleted successfully");
            await loadProviders();
          } catch (err) {
            toast.error("Failed: " + (err as Error).message);
          }
        })();
      },
    });
  };

  const toggleEnabled = async (p: any) => {
    try {
      await adminApi.toggleProvider(p.id, !p.enabled);
      toast.success(
        `Provider ${!p.enabled ? "enabled" : "disabled"} successfully`,
      );
      await loadProviders();
    } catch (err) {
      toast.error("Failed: " + (err as Error).message);
    }
  };

  const restartAgent = (id: string) => {
    setDialog({
      open: true,
      title: "Restart spawn-agent",
      message:
        "Restart the spawn-agent process? Running instances will not be affected.",
      confirmLabel: "Restart",
      showCancel: true,
      onConfirm: () => {
        (async () => {
          try {
            await adminApi.restartProvider(id);
            toast.success(
              "Spawn agent is restarting. It will be back online in a few seconds.",
            );
          } catch (err) {
            toast.error("Failed: " + (err as Error).message);
          }
        })();
      },
    });
  };

  const reinstallAgent = async (id: string) => {
    // Clear any previous provisioning state so modal doesn't auto-start
    setSshPassword("");
    setSshPrivateKey("");
    setRepoUrl("https://github.com/jsonpreet/spawnclaw.git");
    setGithubToken("");
    setForm(emptyForm);
    setProvisioningId(id);
  };

  const updateServer = (id: string) => {
    setDialog({
      open: true,
      title: "Update server",
      message:
        "Update this server? This will run git pull and restart the API and spawn-agent. The server may be briefly unavailable.",
      confirmLabel: "Update",
      showCancel: true,
      onConfirm: () => {
        setUpdatingId(id);
        (async () => {
          try {
            await adminApi.updateServer(id);
            setUpdatingId(null);
            toast.success(
              "The server is pulling latest code and restarting. It may be back in 10–30 seconds.",
            );
          } catch (err) {
            setUpdatingId(null);
            toast.error("Failed: " + (err as Error).message);
          }
        })();
      },
    });
  };

  const clearDockerCache = async (id: string, name: string) => {
    setDialog({
      open: true,
      title: "Clear Docker Cache",
      message: `Clear Docker build cache on ${name}? This fixes "parent snapshot does not exist" build errors.`,
      confirmLabel: "Clear Cache",
      showCancel: true,
      onConfirm: async () => {
        try {
          await adminApi.clearDockerCache(id);
          toast.success(
            "Docker build cache cleared successfully. Try your operation again.",
          );
        } catch (err) {
          toast.error("Failed: " + (err as Error).message);
        }
      },
    });
  };

  const pruneDockerImages = async (id: string, name: string) => {
    setDialog({
      open: true,
      title: "Prune Docker Images",
      message: `Remove dangling Docker images on ${name}? This frees up disk space.`,
      confirmLabel: "Prune",
      showCancel: true,
      onConfirm: async () => {
        try {
          await adminApi.pruneDockerImages(id);
          toast.success(
            "Dangling images removed successfully. Disk space has been freed.",
          );
        } catch (err) {
          toast.error("Failed: " + (err as Error).message);
        }
      },
    });
  };

  const clearDockerCache = async (id: string, name: string) => {
    setDialog({
      open: true,
      title: "Clear Docker Cache",
      message: `Clear Docker build cache on ${name}? This fixes "parent snapshot does not exist" build errors.`,
      confirmLabel: "Clear Cache",
      showCancel: true,
      onConfirm: async () => {
        try {
          await adminApi.clearDockerCache(id);
          setDialog((d) => ({
            ...d,
            open: true,
            title: "Cache Cleared",
            message:
              "Docker build cache cleared successfully. Try your operation again.",
            showCancel: false,
            onConfirm: closeDialog,
          }));
        } catch (err) {
          setDialog((d) => ({
            ...d,
            open: true,
            title: "Error",
            message: "Failed: " + (err as Error).message,
            showCancel: false,
            onConfirm: closeDialog,
          }));
        }
      },
    });
  };

  const pruneDockerImages = async (id: string, name: string) => {
    setDialog({
      open: true,
      title: "Prune Docker Images",
      message: `Remove dangling Docker images on ${name}? This frees up disk space.`,
      confirmLabel: "Prune",
      showCancel: true,
      onConfirm: async () => {
        try {
          await adminApi.pruneDockerImages(id);
          setDialog((d) => ({
            ...d,
            open: true,
            title: "Images Pruned",
            message:
              "Dangling images removed successfully. Disk space has been freed.",
            showCancel: false,
            onConfirm: closeDialog,
          }));
        } catch (err) {
          setDialog((d) => ({
            ...d,
            open: true,
            title: "Error",
            message: "Failed: " + (err as Error).message,
            showCancel: false,
            onConfirm: closeDialog,
          }));
        }
      },
    });
  };

  const healthDot = (status: string) => {
    switch (status) {
      case "healthy":
        return "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.4)]";
      case "degraded":
        return "bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.4)]";
      case "disabled":
        return "bg-gray-400";
      case "unknown":
        return "bg-gray-400 animate-pulse";
      default:
        return "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.4)]";
    }
  };

  const healthLabel = (status: string) => {
    switch (status) {
      case "healthy":
        return "text-emerald-400";
      case "degraded":
        return "text-amber-400";
      case "disabled":
        return "text-gray-500";
      case "unknown":
        return "text-gray-500";
      default:
        return "text-red-400";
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
          <h1 className="font-display font-bold text-2xl text-dark">Servers</h1>
          <p className="text-muted text-sm mt-1">
            Manage your VPS Docker servers.
          </p>
        </div>
        <button
          onClick={openAddForm}
          className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
        >
          + Add Server
        </button>
      </div>

      {/* Add/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="font-display font-bold text-lg text-dark mb-4">
              {editingId ? "Edit Server" : "Add Server"}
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
                    disabled={!!editingId}
                    placeholder="vps-us-1"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="US East VPS"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">
                  VPS IP Address
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={form.vpsIp}
                    onChange={(e) =>
                      setForm({ ...form, vpsIp: e.target.value })
                    }
                    placeholder="167.71.0.1"
                    className="flex-1 bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                  <span className="text-xs text-muted whitespace-nowrap">
                    :4000
                  </span>
                </div>
                {form.vpsIp && (
                  <p className="text-xs text-muted mt-1">
                    URL: http://{form.vpsIp}:4000
                  </p>
                )}
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">Secret</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.secret}
                    onChange={(e) =>
                      setForm({ ...form, secret: e.target.value })
                    }
                    placeholder={
                      editingId
                        ? "Leave blank to keep current"
                        : "spawn-agent secret"
                    }
                    className="flex-1 bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        secret:
                          crypto.randomUUID().replace(/-/g, "") +
                          crypto.randomUUID().replace(/-/g, "").slice(0, 16),
                      })
                    }
                    className="px-4 py-3 bg-light-gray hover:bg-border text-muted rounded-xl text-xs font-medium transition-all duration-300 whitespace-nowrap"
                  >
                    Generate
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Region
                  </label>
                  <input
                    type="text"
                    value={form.region}
                    onChange={(e) =>
                      setForm({ ...form, region: e.target.value })
                    }
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">
                    Max Instances
                  </label>
                  <input
                    type="number"
                    value={form.maxInstances}
                    onChange={(e) =>
                      setForm({ ...form, maxInstances: Number(e.target.value) })
                    }
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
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
              </div>

              {/* Provision toggle - only for new providers */}
              {!editingId && (
                <>
                  <div className="border-t border-border pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <button
                        type="button"
                        onClick={() => setProvisionAfterAdd(!provisionAfterAdd)}
                        className={`w-9 h-5 rounded-full transition-colors relative ${
                          provisionAfterAdd ? "bg-highlight" : "bg-border"
                        }`}
                      >
                        <span
                          className={`block w-3.5 h-3.5 rounded-full bg-white absolute top-[3px] transition-transform ${
                            provisionAfterAdd
                              ? "translate-x-[18px]"
                              : "translate-x-[3px]"
                          }`}
                        />
                      </button>
                      <div>
                        <span className="text-sm text-dark">
                          Auto-provision this VPS
                        </span>
                        <p className="text-xs text-muted">
                          Install Docker, Node.js, spawn-agent via SSH after
                          adding
                        </p>
                      </div>
                    </label>
                  </div>

                  {provisionAfterAdd && (
                    <div className="space-y-3 bg-light-gray border border-border rounded-xl p-4">
                      <p className="text-xs text-muted font-medium uppercase tracking-wider">
                        SSH Credentials
                      </p>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs text-muted block mb-1">
                            SSH Port
                          </label>
                          <input
                            type="number"
                            value={sshPort}
                            onChange={(e) => setSshPort(e.target.value)}
                            className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-muted block mb-1">
                            Username
                          </label>
                          <input
                            type="text"
                            value={sshUsername}
                            onChange={(e) => setSshUsername(e.target.value)}
                            placeholder="root"
                            className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-muted block mb-1">
                          Authentication
                        </label>
                        <div className="flex gap-2 mb-2">
                          <button
                            type="button"
                            onClick={() => setSshAuthMethod("password")}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-300 ${
                              sshAuthMethod === "password"
                                ? "bg-highlight text-white"
                                : "bg-white border border-border text-muted hover:text-dark"
                            }`}
                          >
                            Password
                          </button>
                          <button
                            type="button"
                            onClick={() => setSshAuthMethod("key")}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-300 ${
                              sshAuthMethod === "key"
                                ? "bg-highlight text-white"
                                : "bg-white border border-border text-muted hover:text-dark"
                            }`}
                          >
                            SSH Key
                          </button>
                        </div>
                        {sshAuthMethod === "password" ? (
                          <div className="relative">
                            <input
                              type={showSshPassword ? "text" : "password"}
                              value={sshPassword}
                              onChange={(e) => setSshPassword(e.target.value)}
                              placeholder="SSH password"
                              className="w-full bg-white border border-border rounded-xl px-4 py-3 pr-10 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowSshPassword(!showSshPassword)
                              }
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-dark transition-colors"
                            >
                              {showSshPassword ? (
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
                        ) : (
                          <textarea
                            value={sshPrivateKey}
                            onChange={(e) => setSshPrivateKey(e.target.value)}
                            placeholder={
                              "-----BEGIN OPENSSH PRIVATE KEY-----\n..."
                            }
                            rows={4}
                            className="w-full bg-white border border-border rounded-xl px-4 py-3 text-xs text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300 font-mono"
                          />
                        )}
                      </div>

                      <div>
                        <label className="text-xs text-muted block mb-1">
                          Git Repo URL
                        </label>
                        <input
                          type="text"
                          value={repoUrl}
                          onChange={(e) => setRepoUrl(e.target.value)}
                          placeholder="https://github.com/jsonpreet/spawnclaw.git"
                          className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                        />
                      </div>

                      <div>
                        <label className="text-xs text-muted block mb-1">
                          GitHub Token{" "}
                          <span className="text-muted">
                            (required for private repos)
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            type={showGithubToken ? "text" : "password"}
                            value={githubToken}
                            onChange={(e) => setGithubToken(e.target.value)}
                            placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                            className="w-full bg-white border border-border rounded-xl px-4 py-3 pr-10 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                          />
                          <button
                            type="button"
                            onClick={() => setShowGithubToken(!showGithubToken)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-dark transition-colors"
                          >
                            {showGithubToken ? (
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
                        <p className="text-xs text-muted mt-1">
                          Generate at GitHub → Settings → Developer Settings →
                          Personal Access Tokens → Fine-grained. Needs
                          "Contents" read access.
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowForm(false)}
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
                    : provisionAfterAdd
                      ? "Add & Provision"
                      : "Add Server"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Provider Cards */}
      {providers.length === 0 ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center shadow-sm">
          <p className="text-muted mb-4">No servers configured yet.</p>
          <button
            onClick={openAddForm}
            className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
          >
            Add Your First Server
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {providers.map((p: any) => (
            <Link
              key={p.id}
              href={`/admin/providers/${p.id}`}
              className="bg-white border border-border rounded-2xl p-5 shadow-sm hover:border-highlight hover:shadow-md transition-all duration-300 block"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-3 h-3 rounded-full ${healthDot(p.liveStatus)}`}
                  />
                  <div>
                    <h3 className="font-medium text-dark">{p.name}</h3>
                    <p className="text-xs text-muted font-mono">{p.id}</p>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleEnabled(p);
                  }}
                  className={`text-xs px-2.5 py-1 rounded-md font-medium transition-all duration-300 ${
                    p.enabled
                      ? "bg-brand-green/10 text-brand-green"
                      : "bg-gray-100 text-muted"
                  }`}
                >
                  {p.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>

              {/* Instance slots (control plane) – live Docker state is in Metrics */}
              <div className="mb-3">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-muted">
                    Instance slots (control plane)
                  </span>
                  <span className="text-dark font-medium">
                    {p.running_instances ?? 0} / {p.max_instances}
                  </span>
                </div>
                <div className="h-2 bg-light-gray rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      (p.running_instances ?? 0) >= p.max_instances
                        ? "bg-red-500"
                        : (p.running_instances ?? 0) >= p.max_instances * 0.8
                          ? "bg-amber-500"
                          : "bg-brand-green"
                    }`}
                    style={{
                      width: `${Math.min(100, ((p.running_instances ?? 0) / (p.max_instances || 1)) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-muted mt-1">
                  {p.max_instances - (p.running_instances ?? 0)} slots free ·
                  Live Docker state in Metrics
                </p>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs mb-4">
                <div className="text-muted">URL</div>
                <div className="text-dark truncate">{p.url}</div>
                <div className="text-muted">Region</div>
                <div className="text-dark">{p.region}</div>
                <div className="text-muted">Priority</div>
                <div className="text-dark">{p.priority}</div>
                <div className="text-muted">Health</div>
                <div className={`capitalize ${healthLabel(p.liveStatus)}`}>
                  {p.liveStatus || "unknown"}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setMetricsProviderId(p.id);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-blue-600 hover:bg-blue-50 transition-all duration-300"
                >
                  Metrics
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    updateServer(p.id);
                  }}
                  disabled={updatingId === p.id}
                  className="text-xs px-3 py-1.5 rounded-md text-sky-600 hover:bg-sky-50 transition-all duration-300 disabled:opacity-50"
                  title="Git pull and restart API + spawn-agent"
                >
                  {updatingId === p.id ? "Updating…" : "Update"}
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    restartAgent(p.id);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 transition-all duration-300"
                >
                  Restart
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    reinstallAgent(p.id);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-violet-600 hover:bg-violet-50 transition-all duration-300"
                >
                  Reinstall
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setProvisioningId(p.id);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-highlight hover:bg-highlight/5 transition-all duration-300"
                >
                  Provision
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    clearDockerCache(p.id, p.name);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-orange-600 hover:bg-orange-50 transition-all duration-300"
                >
                  Clear Cache
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    pruneDockerImages(p.id, p.name);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-red-600 hover:bg-red-50 transition-all duration-300"
                >
                  Prune Images
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openEditForm(p);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-muted hover:text-dark hover:bg-light-gray transition-all duration-300"
                >
                  Edit
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    deleteProvider(p.id);
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-red-500 hover:bg-red-50 transition-all duration-300"
                >
                  Delete
                </button>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Metrics Modal */}
      {metricsProviderId && (
        <MetricsModal
          providerId={metricsProviderId}
          providerName={
            providers.find((p) => p.id === metricsProviderId)?.name ||
            metricsProviderId
          }
          onClose={() => setMetricsProviderId(null)}
        />
      )}

      {/* Provisioning Modal */}
      {provisioningId && (
        <ProvisioningModal
          providerId={provisioningId}
          providerUrl={providers.find((p) => p.id === provisioningId)?.url}
          initialSsh={
            // Pass SSH creds if we just added with provision toggle on
            sshPassword || sshPrivateKey
              ? {
                  host: form.vpsIp,
                  port: parseInt(sshPort) || 22,
                  username: sshUsername || "root",
                  password:
                    sshAuthMethod === "password" ? sshPassword : undefined,
                  privateKey:
                    sshAuthMethod === "key" ? sshPrivateKey : undefined,
                  repoUrl: repoUrl || undefined,
                  githubToken: githubToken || undefined,
                }
              : undefined
          }
          onClose={() => {
            setProvisioningId(null);
            // Clear SSH creds after closing
            setSshPassword("");
            setSshPrivateKey("");
          }}
        />
      )}

      <ConfirmDialog
        open={dialog.open}
        onClose={closeDialog}
        title={dialog.title}
        message={dialog.message}
        confirmLabel={dialog.confirmLabel}
        cancelLabel={dialog.cancelLabel}
        variant={dialog.variant}
        showCancel={dialog.showCancel}
        onConfirm={dialog.onConfirm}
        loading={dialog.loading}
      />
    </div>
  );
}
