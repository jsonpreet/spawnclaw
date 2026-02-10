"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@/components/WalletProvider";
import { apiClient, Instance } from "@/lib/api";
import Link from "next/link";

interface Analytics {
  messageCount: number;
  errorCount: number;
  successRate: string;
  toolUsage: Record<string, number>;
  channelActivity: Record<string, number>;
  activityByDay: Array<{ date: string; count: number }>;
}

interface InstanceAnalytics extends Analytics {
  instanceId: string;
}

interface AnalyticsSummary {
  totalInstances: number;
  totalMessages: number;
  totalErrors: number;
  instances: InstanceAnalytics[];
  timestamp: string;
}

export default function AnalyticsPage() {
  const { address, isConnected } = useWallet();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedInstance, setSelectedInstance] = useState<string | null>(null);
  const [instanceAnalytics, setInstanceAnalytics] = useState<Analytics | null>(
    null,
  );

  useEffect(() => {
    if (isConnected && address) {
      loadData();
      const interval = setInterval(loadData, 30000); // Refresh every 30s
      return () => clearInterval(interval);
    }
  }, [isConnected, address]);

  const loadData = async () => {
    try {
      setLoading(true);
      apiClient.setToken(address!);

      // Load instances
      const instancesData = await apiClient.getInstances();
      setInstances(instancesData);

      // Load analytics summary
      const response = await fetch("/api/proxy?path=/analytics/summary/all");
      if (response.ok) {
        const data = await response.json();
        setSummary(data);
      }
    } catch (error) {
      console.error("Failed to load analytics:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadInstanceAnalytics = async (instanceId: string) => {
    try {
      const response = await fetch(`/api/proxy?path=/analytics/${instanceId}`);
      if (response.ok) {
        const data = await response.json();
        setInstanceAnalytics(data.analytics);
        setSelectedInstance(instanceId);
      }
    } catch (error) {
      console.error("Failed to load instance analytics:", error);
    }
  };

  if (!isConnected) return null;

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="font-display font-bold text-2xl text-dark mb-2">
          Analytics
        </h1>
        <p className="text-muted text-sm">
          Monitor usage and performance across all your instances
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="card">
          <div className="text-xs text-muted mb-1">Total Instances</div>
          <div className="text-2xl font-bold text-dark">
            {summary?.totalInstances || 0}
          </div>
        </div>

        <div className="card">
          <div className="text-xs text-muted mb-1">Total Messages</div>
          <div className="text-2xl font-bold text-dark">
            {summary?.totalMessages.toLocaleString() || 0}
          </div>
        </div>

        <div className="card">
          <div className="text-xs text-muted mb-1">Success Rate</div>
          <div className="text-2xl font-bold text-emerald-600">
            {summary
              ? (
                  ((summary.totalMessages - summary.totalErrors) /
                    Math.max(summary.totalMessages, 1)) *
                  100
                ).toFixed(1)
              : 100}
            %
          </div>
        </div>

        <div className="card">
          <div className="text-xs text-muted mb-1">Total Errors</div>
          <div className="text-2xl font-bold text-red-600">
            {summary?.totalErrors || 0}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Instance List */}
        <div className="card">
          <h2 className="font-display font-bold text-base text-dark mb-4">
            Instances
          </h2>

          {instances.length === 0 ? (
            <div className="text-center py-8 text-muted">
              <p className="mb-3">No instances yet</p>
              <Link href="/dashboard/create" className="btn-primary">
                Create Instance
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {instances.map((instance) => {
                const analytics = summary?.instances.find(
                  (i) => i.instanceId === instance.id,
                );
                const isSelected = selectedInstance === instance.id;

                return (
                  <button
                    key={instance.id}
                    onClick={() => loadInstanceAnalytics(instance.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-all ${
                      isSelected
                        ? "border-highlight bg-highlight/5"
                        : "border-border hover:border-muted hover:bg-accent/30"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-dark capitalize">
                        {instance.activator}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium ${
                          instance.status === "running"
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-gray-50 text-muted"
                        }`}
                      >
                        {instance.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-muted">Messages:</span>{" "}
                        <span className="font-medium text-dark">
                          {analytics?.messageCount || 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted">Errors:</span>{" "}
                        <span className="font-medium text-red-600">
                          {analytics?.errorCount || 0}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Instance Details */}
        <div className="card">
          <h2 className="font-display font-bold text-base text-dark mb-4">
            {selectedInstance ? "Instance Analytics" : "Select an Instance"}
          </h2>

          {!selectedInstance ? (
            <div className="text-center py-12 text-muted">
              <p className="text-sm">
                Select an instance from the list to view detailed analytics
              </p>
            </div>
          ) : !instanceAnalytics ? (
            <div className="text-center py-12">
              <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto" />
            </div>
          ) : (
            <div className="space-y-4">
              {/* Message Stats */}
              <div className="bg-light-gray rounded-lg p-4">
                <h3 className="text-sm font-semibold text-dark mb-3">
                  Message Statistics
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-muted mb-1">Total Messages</div>
                    <div className="text-lg font-bold text-dark">
                      {instanceAnalytics.messageCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted mb-1">Errors</div>
                    <div className="text-lg font-bold text-red-600">
                      {instanceAnalytics.errorCount}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-muted mb-1">Success Rate</div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-white rounded-full h-2">
                        <div
                          className="bg-emerald-500 h-2 rounded-full"
                          style={{
                            width: `${instanceAnalytics.successRate}%`,
                          }}
                        />
                      </div>
                      <span className="text-sm font-medium text-emerald-600">
                        {instanceAnalytics.successRate}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Channel Activity */}
              {Object.keys(instanceAnalytics.channelActivity).length > 0 && (
                <div className="bg-light-gray rounded-lg p-4">
                  <h3 className="text-sm font-semibold text-dark mb-3">
                    Channel Activity
                  </h3>
                  <div className="space-y-2">
                    {Object.entries(instanceAnalytics.channelActivity).map(
                      ([channel, count]) => (
                        <div key={channel} className="flex items-center gap-2">
                          <span className="text-sm text-muted capitalize w-24">
                            {channel}
                          </span>
                          <div className="flex-1 bg-white rounded-full h-2">
                            <div
                              className="bg-highlight h-2 rounded-full"
                              style={{
                                width: `${
                                  (count / instanceAnalytics.messageCount) * 100
                                }%`,
                              }}
                            />
                          </div>
                          <span className="text-sm font-medium text-dark w-12 text-right">
                            {count}
                          </span>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              )}

              {/* Tool Usage */}
              {Object.keys(instanceAnalytics.toolUsage).length > 0 && (
                <div className="bg-light-gray rounded-lg p-4">
                  <h3 className="text-sm font-semibold text-dark mb-3">
                    Tool Usage
                  </h3>
                  <div className="space-y-2">
                    {Object.entries(instanceAnalytics.toolUsage)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 5)
                      .map(([tool, count]) => (
                        <div
                          key={tool}
                          className="flex items-center justify-between text-sm"
                        >
                          <span className="text-muted font-mono">{tool}</span>
                          <span className="font-medium text-dark">{count}</span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Activity by Day */}
              {instanceAnalytics.activityByDay.length > 0 && (
                <div className="bg-light-gray rounded-lg p-4">
                  <h3 className="text-sm font-semibold text-dark mb-3">
                    Activity (Last 7 Days)
                  </h3>
                  <div className="space-y-2">
                    {instanceAnalytics.activityByDay.map((day) => (
                      <div key={day.date} className="flex items-center gap-2">
                        <span className="text-xs text-muted w-24">
                          {new Date(day.date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                        <div className="flex-1 bg-white rounded-full h-2">
                          <div
                            className="bg-highlight h-2 rounded-full"
                            style={{
                              width: `${
                                (day.count /
                                  Math.max(
                                    ...instanceAnalytics.activityByDay.map(
                                      (d) => d.count,
                                    ),
                                  )) *
                                100
                              }%`,
                            }}
                          />
                        </div>
                        <span className="text-sm font-medium text-dark w-12 text-right">
                          {day.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
