"use client";

import { useState, useEffect } from "react";
import { adminApi } from "@/lib/admin-api";

interface Stats {
  totalUsers: number;
  totalInstances: number;
  runningInstances: number;
  stoppedInstances: number;
  userDepositsUsd: number;
  adminAdjustmentsUsd: number;
  totalProviders?: number;
}

interface X402Status {
  enabled: boolean;
  facilitator?: string;
  network?: string;
  prices?: {
    instanceCreate: string;
    creditPurchase: string;
  };
  currency?: string;
  message?: string;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [providers, setProviders] = useState<any[]>([]);
  const [x402Status, setX402Status] = useState<X402Status | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [s, p, x402] = await Promise.all([
        adminApi.getStats(),
        adminApi.getProviders(),
        adminApi
          .getX402Status()
          .catch(() => ({ enabled: false, message: "Not available" })),
      ]);
      setStats(s);
      setProviders(p);
      setX402Status(x402);
    } catch (err) {
      console.error("Failed to load dashboard:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const statCards = [
    {
      label: "Total Users",
      value: stats?.totalUsers ?? 0,
      color: "text-blue-600",
    },
    {
      label: "Running Instances",
      value: stats?.runningInstances ?? 0,
      color: "text-emerald-600",
    },
    {
      label: "Servers",
      value: stats?.totalProviders ?? providers.length,
      color: "text-highlight",
    },
    {
      label: "User Deposits",
      value: `$${(stats?.userDepositsUsd ?? 0).toFixed(2)}`,
      color: "text-amber-600",
    },
    {
      label: "Admin Credits",
      value: `$${(stats?.adminAdjustmentsUsd ?? 0).toFixed(2)}`,
      color: "text-violet-600",
    },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-display font-bold text-2xl text-dark">Dashboard</h1>
        <p className="text-muted text-sm mt-1">
          Overview of your SpawnClaw infrastructure.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-white border border-border rounded-2xl p-6 shadow-sm"
          >
            <div className="text-xs text-muted uppercase tracking-wider mb-2">
              {card.label}
            </div>
            <div className={`text-2xl font-bold ${card.color}`}>
              {card.value}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
        <h2 className="font-display font-bold text-lg text-dark mb-4">
          Server Health
        </h2>
        {providers.length === 0 ? (
          <p className="text-muted text-sm">
            No servers configured. Add one in the Servers page.
          </p>
        ) : (
          <div className="space-y-3">
            {providers.map((p: any) => (
              <div
                key={p.id}
                className="flex items-center justify-between py-3 border-b border-border last:border-0"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      p.liveStatus === "healthy"
                        ? "bg-emerald-500"
                        : p.liveStatus === "degraded"
                          ? "bg-amber-500"
                          : p.liveStatus === "disabled" ||
                              p.liveStatus === "unknown"
                            ? "bg-gray-400"
                            : "bg-red-500"
                    }`}
                  />
                  <div>
                    <div className="font-medium text-sm text-dark">
                      {p.name}
                    </div>
                    <div className="text-xs text-muted">
                      {p.region} &middot; {p.url}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted">
                  <span>Total: {p.total_instances ?? 0}</span>
                  <span>Running: {p.running_instances ?? 0}</span>
                  <span>{p.enabled ? "Enabled" : "Disabled"}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {x402Status && (
        <div className="bg-white border border-border rounded-2xl p-6 shadow-sm mt-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-lg text-dark">
              x402 Payments
            </h2>
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                x402Status.enabled
                  ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                  : "bg-gray-50 text-gray-600 border border-gray-200"
              }`}
            >
              {x402Status.enabled ? "Enabled" : "Disabled"}
            </span>
          </div>

          {x402Status.enabled ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-muted uppercase tracking-wider mb-1">
                  Currency
                </div>
                <div className="font-medium text-dark">
                  {x402Status.currency || "USDC"}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted uppercase tracking-wider mb-1">
                  Network
                </div>
                <div className="font-medium text-dark font-mono text-sm">
                  {x402Status.network || "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted uppercase tracking-wider mb-1">
                  Instance Price
                </div>
                <div className="font-medium text-dark">
                  {x402Status.prices?.instanceCreate || "-"}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted uppercase tracking-wider mb-1">
                  Credit Price
                </div>
                <div className="font-medium text-dark">
                  {x402Status.prices?.creditPurchase || "-"}
                </div>
              </div>
              {x402Status.facilitator && (
                <div className="col-span-2 md:col-span-4">
                  <div className="text-xs text-muted uppercase tracking-wider mb-1">
                    Facilitator
                  </div>
                  <div className="font-medium text-dark font-mono text-sm">
                    {x402Status.facilitator}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm text-muted">
              {x402Status.message ||
                "x402 payments are disabled. Enable in Settings."}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
