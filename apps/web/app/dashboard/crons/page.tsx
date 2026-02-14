"use client";

import { useState, useEffect } from "react";
import { apiClient, Instance } from "@/lib/api";
import Link from "next/link";

export default function CronsPage() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedInstance, setSelectedInstance] = useState<Instance | null>(
    null,
  );
  const [cronJobs, setCronJobs] = useState<any[]>([]);
  const [cronStatus, setCronStatus] = useState<any>(null);
  const [cronLoading, setCronLoading] = useState(false);
  const [cronError, setCronError] = useState<string | null>(null);

  const loadInstances = async () => {
    try {
      const data = await apiClient.getInstances();
      const runningInstances = data.filter((i) => i.status === "running");
      setInstances(runningInstances);
      if (runningInstances.length > 0 && !selectedInstance) {
        setSelectedInstance(runningInstances[0]);
      }
    } catch (err) {
      console.error("Failed to load instances:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInstances();
  }, []);

  useEffect(() => {
    if (selectedInstance) {
      loadCronJobs();
    }
  }, [selectedInstance]);

  const loadCronJobs = async () => {
    if (!selectedInstance || selectedInstance.status !== "running") return;

    setCronLoading(true);
    setCronError(null);
    try {
      const [jobs, status] = await Promise.all([
        apiClient.getCronJobs(selectedInstance.id),
        apiClient.getCronStatus(selectedInstance.id),
      ]);
      setCronJobs(jobs || []);
      setCronStatus(status);
    } catch (err) {
      setCronError((err as Error).message);
    } finally {
      setCronLoading(false);
    }
  };

  const handleRunJob = async (jobId: string) => {
    if (!selectedInstance) return;
    try {
      await apiClient.runCronJob(selectedInstance.id, jobId);
      loadCronJobs();
    } catch (err) {
      console.error("Failed to run job:", err);
    }
  };

  const handleToggleJob = async (jobId: string, enabled: boolean) => {
    if (!selectedInstance) return;
    try {
      await apiClient.updateCronJob(selectedInstance.id, jobId, {
        enabled: !enabled,
      });
      loadCronJobs();
    } catch (err) {
      console.error("Failed to toggle job:", err);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    if (!selectedInstance) return;
    if (!confirm("Are you sure you want to delete this cron job?")) return;
    try {
      await apiClient.deleteCronJob(selectedInstance.id, jobId);
      loadCronJobs();
    } catch (err) {
      console.error("Failed to delete job:", err);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-display font-bold text-2xl text-dark mb-1">
          Cron Jobs
        </h1>
        <p className="text-muted text-sm">
          Schedule automated tasks for your agent instances
        </p>
      </div>

      {/* Instance Selector */}
      <div className="bg-white border border-border rounded-xl p-5 mb-6">
        <label className="text-xs text-muted uppercase tracking-wider mb-2 block">
          Select Instance
        </label>
        <select
          value={selectedInstance?.id || ""}
          onChange={(e) => {
            const instance = instances.find((i) => i.id === e.target.value);
            setSelectedInstance(instance || null);
          }}
          className="w-full bg-light-gray border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
        >
          {instances.length === 0 ? (
            <option value="">No running instances</option>
          ) : (
            instances.map((instance) => (
              <option key={instance.id} value={instance.id}>
                {instance.id.slice(0, 8)} ({instance.channel})
              </option>
            ))
          )}
        </select>
      </div>

      {!selectedInstance ? (
        <div className="text-center py-12 text-muted">
          Select a running instance to manage cron jobs
        </div>
      ) : selectedInstance.status !== "running" ? (
        <div className="text-center py-12">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 inline-block">
            <p className="text-amber-700">
              Instance must be running to manage cron jobs.
            </p>
            <Link
              href={`/dashboard/instances/${selectedInstance.id}`}
              className="text-highlight hover:underline text-sm mt-2 inline-block"
            >
              View Instance →
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Cron Status */}
          {cronStatus && (
            <div className="grid md:grid-cols-3 gap-4 mb-6">
              <div className="bg-white border border-border rounded-xl p-4">
                <div className="text-xs text-muted uppercase tracking-wider mb-1">
                  Status
                </div>
                <div className="text-lg font-bold text-dark">
                  {cronStatus.status || "unknown"}
                </div>
              </div>
              <div className="bg-white border border-border rounded-xl p-4">
                <div className="text-xs text-muted uppercase tracking-wider mb-1">
                  Active Jobs
                </div>
                <div className="text-lg font-bold text-dark">
                  {cronStatus.activeJobs || 0}
                </div>
              </div>
              <div className="bg-white border border-border rounded-xl p-4">
                <div className="text-xs text-muted uppercase tracking-wider mb-1">
                  Total Jobs
                </div>
                <div className="text-lg font-bold text-dark">
                  {cronStatus.totalJobs || 0}
                </div>
              </div>
            </div>
          )}

          {/* Cron Jobs List */}
          <div className="bg-white border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-semibold text-base text-dark">
                Cron Jobs
              </h2>
              <button
                onClick={loadCronJobs}
                disabled={cronLoading}
                className="text-sm text-highlight hover:underline disabled:opacity-50"
              >
                Refresh
              </button>
            </div>

            {cronLoading ? (
              <div className="text-center py-8">
                <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto" />
              </div>
            ) : cronError ? (
              <div className="text-red-500 text-sm">{cronError}</div>
            ) : cronJobs.length === 0 ? (
              <div className="text-center py-8 text-muted">
                <p className="mb-2">No cron jobs configured</p>
                <Link
                  href={`/dashboard/instances/${selectedInstance.id}#cron`}
                  className="text-highlight hover:underline text-sm"
                >
                  Create a cron job in instance settings →
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {cronJobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-4 border border-border rounded-xl hover:bg-light-gray transition-colors"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-dark">
                        {job.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleRunJob(job.id)}
                          className="text-xs px-2 py-1 bg-highlight/10 text-highlight rounded hover:bg-highlight/20"
                        >
                          Run Now
                        </button>
                        <button
                          onClick={() => handleToggleJob(job.id, job.enabled)}
                          className={`text-xs px-2 py-1 rounded ${
                            job.enabled
                              ? "bg-amber-50 text-amber-600 hover:bg-amber-100"
                              : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                          }`}
                        >
                          {job.enabled ? "Disable" : "Enable"}
                        </button>
                        <button
                          onClick={() => handleDeleteJob(job.id)}
                          className="text-xs px-2 py-1 bg-red-50 text-red-600 rounded hover:bg-red-100"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <div className="text-xs text-muted mb-2">
                      {job.schedule?.kind === "cron"
                        ? `Cron: ${job.schedule.expr}`
                        : job.schedule?.kind === "every"
                          ? `Every ${(job.schedule.everyMs / 60000).toFixed(0)} minutes`
                          : job.schedule?.kind === "at"
                            ? `At: ${job.schedule.at}`
                            : "Unknown schedule"}
                    </div>
                    {job.state?.nextRunAtMs && (
                      <div className="text-xs text-muted">
                        Next run:{" "}
                        {new Date(job.state.nextRunAtMs).toLocaleString()}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Help Section */}
          <div className="bg-light-gray rounded-xl p-5 mt-6">
            <h3 className="font-display font-semibold text-dark mb-3">
              About Cron Jobs
            </h3>
            <div className="grid md:grid-cols-2 gap-4 text-sm text-muted">
              <div>
                <h4 className="font-medium text-dark mb-1">Schedule Types</h4>
                <ul className="text-xs space-y-1">
                  <li>
                    • <strong>Cron</strong> - Unix cron expressions (e.g. `0 9 *
                    * *`)
                  </li>
                  <li>
                    • <strong>Interval</strong> - Every X minutes/hours
                  </li>
                  <li>
                    • <strong>One-time</strong> - Run once at specific time
                  </li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium text-dark mb-1">Job Types</h4>
                <ul className="text-xs space-y-1">
                  <li>
                    • <strong>System Event</strong> - Send events to agent
                  </li>
                  <li>
                    • <strong>Agent Message</strong> - Send messages to agent
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
