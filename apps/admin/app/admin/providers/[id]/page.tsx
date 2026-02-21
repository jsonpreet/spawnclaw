"use client";

import { useState, useEffect, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { adminApi } from "@/lib/admin-api";
import ProvisioningModal from "@/components/ProvisioningModal";

interface StepInfo {
  name: string;
  label: string;
  status: "pending" | "running" | "done" | "failed";
  output: string;
}

interface ProvisioningJob {
  providerId: string;
  status: "running" | "completed" | "failed" | "cancelled";
  startedAt: string;
  currentStep: number;
  steps: StepInfo[];
  error: string | null;
}

interface Provider {
  id: string;
  name: string;
  url: string;
  region: string;
  priority: number;
  max_instances: number;
  running_instances: number;
  enabled: boolean;
  liveStatus: string;
}

interface Instance {
  id: string;
  user_id?: string;
  wallet_address?: string;
  provider?: string;
  channel: string;
  model?: string;
  status: string;
  created_at: string;
}

export default function ServerDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const providerId = params.id as string;

  const [provider, setProvider] = useState<Provider | null>(null);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [instancesLoading, setInstancesLoading] = useState(true);
  const [job, setJob] = useState<ProvisioningJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [selectedInstanceLogs, setSelectedInstanceLogs] = useState<
    string | null
  >(null);
  const [instanceLogs, setInstanceLogs] = useState<string>("");
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadProviderData();
    loadInstances();
    loadJobStatus();
    const interval = setInterval(() => {
      loadJobStatus();
      loadInstances();
    }, 3000);
    return () => clearInterval(interval);
  }, [providerId]);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [instanceLogs]);

  const loadProviderData = async () => {
    try {
      const providers = await adminApi.getProviders();
      const providerData = providers.find((p: Provider) => p.id === providerId);
      setProvider(providerData || null);
      setLoading(false);
    } catch (err) {
      console.error("Failed to load provider:", err);
      setLoading(false);
    }
  };

  const loadInstances = async () => {
    try {
      const allInstances = await adminApi.getInstances();
      const providerInstances = allInstances.filter(
        (i: Instance) => i.provider === providerId,
      );
      setInstances(providerInstances);
      setInstancesLoading(false);
    } catch (err) {
      console.error("Failed to load instances:", err);
      setInstancesLoading(false);
    }
  };

  const loadJobStatus = async () => {
    try {
      const data = await adminApi.getProvisioningStatus(providerId);
      setJob(data);
    } catch (err: any) {
      // 404 means no provisioning job exists (normal if never provisioned)
      if (
        err?.message?.includes("404") ||
        err?.message?.includes("No provisioning job")
      ) {
        setJob(null);
        return;
      }
      console.error("Failed to load job status:", err);
    }
  };

  const loadInstanceLogs = async (instanceId: string) => {
    try {
      const data = await adminApi.getInstanceLogs(instanceId);
      setInstanceLogs(data.logs || "");
      setSelectedInstanceLogs(instanceId);
    } catch (err) {
      console.error("Failed to load instance logs:", err);
    }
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

  const stepIcon = (status: string) => {
    switch (status) {
      case "done":
        return (
          <div className="w-5 h-5 rounded-full bg-brand-green/10 flex items-center justify-center">
            <svg
              className="w-3 h-3 text-brand-green"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                clipRule="evenodd"
              />
            </svg>
          </div>
        );
      case "running":
        return (
          <div className="w-5 h-5 rounded-full bg-highlight/10 flex items-center justify-center">
            <div className="w-3 h-3 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
          </div>
        );
      case "failed":
        return (
          <div className="w-5 h-5 rounded-full bg-red-500/10 flex items-center justify-center">
            <svg
              className="w-3 h-3 text-red-500"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l4.293 1.293a1 1 0 001.414-1.414L11.414 10l4.293 1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                clipRule="evenodd"
              />
            </svg>
          </div>
        );
      default:
        return (
          <div className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-gray-400" />
          </div>
        );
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
    <>
      {/* Header - spans full width */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <button
              onClick={() => router.back()}
              className="text-sm text-muted hover:text-dark transition-colors flex items-center gap-1"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Back to Servers
            </button>
          </div>
          <h1 className="font-display font-bold text-2xl text-dark">
            {provider?.name || providerId}
          </h1>
          <p className="text-muted text-sm mt-1">
            Server information and instances
          </p>
        </div>
        <button
          onClick={() => setShowProvisionModal(true)}
          className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300"
        >
          Re-provision Server
        </button>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column */}
        <div className="space-y-6">
          {/* Server Information Card */}
          {provider && (
            <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
              <h3 className="font-display font-bold text-base text-dark mb-4">
                Server Information
              </h3>
              <div className="flex items-start gap-4 mb-4">
                <div
                  className={`w-3 h-3 rounded-full ${healthDot(provider.liveStatus)} flex-shrink-0 mt-1`}
                />
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-3">
                    <h2 className="font-display font-bold text-lg text-dark">
                      {provider.name}
                    </h2>
                    <button
                      className={`text-xs px-2.5 py-1 rounded-md font-medium transition-all duration-300 ${
                        provider.enabled
                          ? "bg-brand-green/10 text-brand-green"
                          : "bg-gray-100 text-muted"
                      }`}
                    >
                      {provider.enabled ? "Enabled" : "Disabled"}
                    </button>
                  </div>
                  <p className="text-xs text-muted font-mono">{provider.id}</p>
                </div>
              </div>

              {/* Instance slots */}
              <div className="mb-4">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-muted">
                    Instance slots (control plane)
                  </span>
                  <span className="text-dark font-medium">
                    {provider.running_instances ?? 0} / {provider.max_instances}
                  </span>
                </div>
                <div className="h-2 bg-light-gray rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      (provider.running_instances ?? 0) >=
                      provider.max_instances
                        ? "bg-red-500"
                        : (provider.running_instances ?? 0) >=
                            provider.max_instances * 0.8
                          ? "bg-amber-500"
                          : "bg-brand-green"
                    }`}
                    style={{
                      width: `${Math.min(100, ((provider.running_instances ?? 0) / (provider.max_instances || 1)) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-muted mt-1">
                  {provider.max_instances - (provider.running_instances ?? 0)}{" "}
                  slots free · Live Docker state in Metrics
                </p>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div className="text-muted">URL</div>
                <div className="text-dark truncate">{provider.url}</div>
                <div className="text-muted">Region</div>
                <div className="text-dark">{provider.region}</div>
                <div className="text-muted">Priority</div>
                <div className="text-dark">{provider.priority}</div>
                <div className="text-muted">Health</div>
                <div
                  className={`capitalize ${healthLabel(provider.liveStatus)}`}
                >
                  {provider.liveStatus || "unknown"}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-1.5 border-t border-border pt-4 mt-4">
                <button
                  onClick={() =>
                    router.push(`/admin/providers/${providerId}?metrics=true`)
                  }
                  className="text-xs px-3 py-1.5 rounded-md text-blue-600 hover:bg-blue-50 transition-all duration-300"
                >
                  Metrics
                </button>
                <button
                  onClick={async () => {
                    await adminApi.updateServer(providerId);
                    alert(
                      "Update started. The server will be back in 10-30 seconds.",
                    );
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-sky-600 hover:bg-sky-50 transition-all duration-300"
                >
                  Update
                </button>
                <button
                  onClick={async () => {
                    await adminApi.restartProvider(providerId);
                    alert("Spawn agent is restarting.");
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 transition-all duration-300"
                >
                  Restart
                </button>
                <button
                  onClick={() => setShowProvisionModal(true)}
                  className="text-xs px-3 py-1.5 rounded-md text-highlight hover:bg-highlight/5 transition-all duration-300"
                >
                  Provision
                </button>
                <button
                  onClick={() => setShowProvisionModal(true)}
                  className="text-xs px-3 py-1.5 rounded-md text-violet-600 hover:bg-violet-50 transition-all duration-300"
                >
                  Reinstall
                </button>
                <button
                  onClick={async () => {
                    await adminApi.clearDockerCache(providerId);
                    alert("Docker cache cleared.");
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-orange-600 hover:bg-orange-50 transition-all duration-300"
                >
                  Clear Cache
                </button>
                <button
                  onClick={async () => {
                    await adminApi.pruneDockerImages(providerId);
                    alert("Docker images pruned.");
                  }}
                  className="text-xs px-3 py-1.5 rounded-md text-red-600 hover:bg-red-50 transition-all duration-300"
                >
                  Prune Images
                </button>
              </div>
            </div>
          )}

          {/* Instances Table */}
          <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-base text-dark">
                Instances on This Server
              </h3>
              <span className="text-xs text-muted">
                {instances.length} instance{instances.length !== 1 ? "s" : ""}
              </span>
            </div>

            {instancesLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
              </div>
            ) : instances.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-muted">
                  No instances running on this server.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-3 px-4 text-muted font-medium">
                        Instance ID
                      </th>
                      <th className="text-left py-3 px-4 text-muted font-medium">
                        User
                      </th>
                      <th className="text-left py-3 px-4 text-muted font-medium">
                        Channel
                      </th>
                      <th className="text-left py-3 px-4 text-muted font-medium">
                        Model
                      </th>
                      <th className="text-left py-3 px-4 text-muted font-medium">
                        Status
                      </th>
                      <th className="text-left py-3 px-4 text-muted font-medium">
                        Created
                      </th>
                      <th className="text-left py-3 px-4 text-muted font-medium">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {instances.map((instance) => (
                      <tr
                        key={instance.id}
                        className="border-b border-border hover:bg-light-gray transition-colors"
                      >
                        <td className="py-3 px-4">
                          <span className="font-mono text-highlight">
                            {instance.id}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {instance.user_id || instance.wallet_address || "-"}
                        </td>
                        <td className="py-3 px-4">{instance.channel || "-"}</td>
                        <td className="py-3 px-4">{instance.model || "-"}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-medium px-2.5 py-1 rounded-md ${
                              instance.status === "running"
                                ? "bg-brand-green/10 text-brand-green"
                                : instance.status === "stopped"
                                  ? "bg-red-500/10 text-red-500"
                                  : "bg-gray-100 text-muted"
                            }`}
                          >
                            {instance.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-muted text-xs">
                          {instance.created_at
                            ? new Date(instance.created_at).toLocaleDateString()
                            : "-"}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => loadInstanceLogs(instance.id)}
                            className="text-xs text-highlight hover:underline font-medium"
                          >
                            View Logs
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Provisioning Progress Section */}
          {job && (
            <div className="space-y-6">
              {/* Status Overview */}
              <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h2 className="font-display font-bold text-lg text-dark">
                        {job.status === "running"
                          ? "Provisioning in Progress"
                          : job.status === "completed"
                            ? "Provisioning Complete"
                            : job.status === "failed"
                              ? "Provisioning Failed"
                              : "Provisioning Cancelled"}
                      </h2>
                      {job.status === "running" && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-highlight/10 rounded-full">
                          <div className="w-1.5 h-1.5 rounded-full bg-highlight animate-pulse" />
                          <span className="text-xs font-medium text-highlight uppercase tracking-wider">
                            In Progress
                          </span>
                        </div>
                      )}
                      {job.status === "completed" && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-brand-green/10 rounded-full">
                          <svg
                            className="w-3.5 h-3.5 text-brand-green"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                              clipRule="evenodd"
                            />
                          </svg>
                          <span className="text-xs font-medium text-brand-green uppercase tracking-wider">
                            Complete
                          </span>
                        </div>
                      )}
                      {job.status === "failed" && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-red-500/10 rounded-full">
                          <svg
                            className="w-3.5 h-3.5 text-red-500"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                              clipRule="evenodd"
                            />
                          </svg>
                          <span className="text-xs font-medium text-red-500 uppercase tracking-wider">
                            Failed
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      Started: {new Date(job.startedAt).toLocaleString()}
                    </p>
                  </div>

                  {/* Progress indicator */}
                  {job.steps &&
                    (() => {
                      const workingSteps = job.steps.slice(0, -1);
                      const completedSteps = workingSteps.filter(
                        (s) => s.status === "done",
                      ).length;
                      const totalSteps = workingSteps.length;
                      const progress = Math.round(
                        (completedSteps / totalSteps) * 100,
                      );
                      return (
                        <div className="text-right">
                          <div className="text-2xl font-bold text-dark">
                            {progress}%
                          </div>
                          <div className="text-xs text-muted">
                            {completedSteps} of {totalSteps} steps
                          </div>
                        </div>
                      );
                    })()}
                </div>

                {/* Progress bar */}
                {job?.steps && (
                  <div className="mb-4">
                    <div className="h-2 bg-light-gray rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          job.status === "failed"
                            ? "bg-red-500"
                            : job.status === "completed"
                              ? "bg-brand-green"
                              : "bg-highlight"
                        }`}
                        style={{
                          width: `${(() => {
                            const workingSteps = job.steps.slice(0, -1);
                            const completedSteps = workingSteps.filter(
                              (s) => s.status === "done",
                            ).length;
                            const totalSteps = workingSteps.length;
                            return (completedSteps / totalSteps) * 100;
                          })()}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Error message */}
                {job.error && (
                  <div className="bg-red-50 border border-red-200 text-red-600 rounded-xl p-4">
                    <p className="font-medium text-sm">Error</p>
                    <p className="text-sm mt-1">{job.error}</p>
                  </div>
                )}
              </div>

              {/* Steps Progress */}
              <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
                <h3 className="font-display font-bold text-base text-dark mb-4">
                  Provisioning Steps
                </h3>
                <div className="space-y-1">
                  {job?.steps.map((step, i) => (
                    <div
                      key={step.name}
                      className={`flex items-start gap-3 px-3 py-2 rounded-lg transition-colors ${
                        step.status === "running"
                          ? "bg-light-gray border border-border"
                          : ""
                      }`}
                    >
                      <div className="flex-shrink-0 mt-0.5">
                        {stepIcon(step.status)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted font-mono w-4">
                            {i + 1}
                          </span>
                          <p
                            className={`text-sm ${
                              step.status === "done"
                                ? "text-muted"
                                : step.status === "running"
                                  ? "text-dark font-medium"
                                  : step.status === "failed"
                                    ? "text-red-500"
                                    : "text-gray-400"
                            }`}
                          >
                            {step.label}
                          </p>
                        </div>
                        {step.output &&
                          (step.status === "done" ||
                            step.status === "running" ||
                            step.status === "failed") && (
                            <p
                              className={`text-xs mt-0.5 ml-6 truncate ${
                                step.status === "failed"
                                  ? "text-red-400"
                                  : "text-muted"
                              }`}
                            >
                              {step.output}
                            </p>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Full Logs */}
              <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display font-bold text-base text-dark">
                    Provisioning Logs
                  </h3>
                  {job?.steps && job.steps.some((s) => s.output) && (
                    <button
                      onClick={() => {
                        const allLogs = job.steps
                          .filter((s) => s.output)
                          .map((s) => `[${s.label}]\n${s.output}`)
                          .join("\n\n");
                        navigator.clipboard.writeText(allLogs);
                      }}
                      className="text-xs text-highlight hover:underline uppercase tracking-wider font-bold"
                    >
                      Copy All Logs
                    </button>
                  )}
                </div>

                <div className="bg-dark rounded-xl p-4 font-mono text-xs text-gray-300 overflow-y-auto whitespace-pre-wrap leading-relaxed border border-white/5 max-h-[600px] custom-scrollbar">
                  {job?.steps && job.steps.some((s) => s.output) ? (
                    <>
                      {job.steps
                        .filter((s) => s.output)
                        .map((step, idx) => (
                          <div key={step.name} className="mb-4 last:mb-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span
                                className={`font-bold uppercase ${
                                  step.status === "failed"
                                    ? "text-red-400"
                                    : step.status === "running"
                                      ? "text-highlight"
                                      : "text-brand-green"
                                }`}
                              >
                                [{step.label}]
                              </span>
                              <span className="text-gray-500 text-xs">
                                {new Date(job.startedAt).toLocaleTimeString()}
                              </span>
                            </div>
                            <pre className="text-gray-300 whitespace-pre-wrap">
                              {step.output}
                            </pre>
                            {idx <
                              job.steps.filter((s) => s.output).length - 1 && (
                              <div className="border-t border-gray-700 my-3" />
                            )}
                          </div>
                        ))}
                    </>
                  ) : (
                    <div className="flex items-center justify-center h-32 text-muted">
                      {job.status === "running"
                        ? "Waiting for logs..."
                        : "No logs available"}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Instance Logs Modal */}
      {selectedInstanceLogs && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <h3 className="font-display font-bold text-lg text-dark">
                Instance Logs: {selectedInstanceLogs}
              </h3>
              <button
                onClick={() => {
                  setSelectedInstanceLogs(null);
                  setInstanceLogs("");
                }}
                className="text-muted hover:text-dark transition-colors"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-dark">
              <pre className="font-mono text-xs text-gray-300 whitespace-pre-wrap leading-relaxed">
                {instanceLogs || "No logs available"}
              </pre>
              <div ref={logsEndRef} />
            </div>
            <div className="flex items-center justify-between p-4 border-t border-border bg-light-gray">
              <span className="text-xs text-muted">
                {instanceLogs ? instanceLogs.split("\n").length : 0} lines
              </span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(instanceLogs);
                }}
                disabled={!instanceLogs}
                className="text-xs text-highlight hover:underline font-medium disabled:opacity-30 disabled:cursor-not-allowed"
              >
                Copy Logs
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Provisioning Modal */}
      {showProvisionModal && (
        <ProvisioningModal
          providerId={providerId}
          onClose={() => {
            setShowProvisionModal(false);
            loadJobStatus();
            loadProviderData();
          }}
        />
      )}
    </>
  );
}
