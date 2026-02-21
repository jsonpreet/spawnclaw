"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";
import { Instance } from "@spawnclaw/lib";

interface UsageData {
  instanceId: string;
  keyHash: string;
  keyName: string;
  status: string;
  limitUsd: number;
  usageUsd: number;
  remainingUsd: number;
  percentUsed: number;
  lastSyncedAt: string | null;
  createdAt: string;
}

interface UsageActivityProps {
  instance: Instance;
}

export default function UsageActivity({
  instance,
}: UsageActivityProps) {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allocateDialogOpen, setAllocateDialogOpen] = useState(false);
  const [creditsToAllocate, setCreditsToAllocate] = useState("");
  const [allocating, setAllocating] = useState(false);
  const [allocateSuccess, setAllocateSuccess] = useState<string | null>(null);
  const [allocateError, setAllocateError] = useState<string | null>(null);

  const instanceId = instance.id;
  const instanceStatus = instance.status;   
  const isRunning = instanceStatus === "running";
  const model = instance.selectedModels && instance.selectedModels.length > 0
    ? instance.selectedModels[0]
    : undefined;
  const loadUsage = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.getInstanceUsage(instanceId);
      setUsage(data);
    } catch (err) {
      console.error("Failed to load usage:", err);
      // Don't show error for new instances without API key yet
      const errMsg = err instanceof Error ? err.message : "";
      if (!errMsg.includes("No API key")) {
        setError("Failed to load usage data");
      }
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (isRunning) {
      loadUsage();
      // Refresh every 1 hour for usage updates (OpenRouter API calls are expensive)
      const interval = setInterval(loadUsage, 3600000);
      return () => clearInterval(interval);
    }
  }, [instanceId, instanceStatus]);


  const handleAllocate = async () => {
    const credits = parseInt(creditsToAllocate);
    if (!credits || credits <= 0) {
      setAllocateError("Please enter a valid number of credits");
      return;
    }

    try {
      setAllocating(true);
      setAllocateError(null);
      setAllocateSuccess(null);

      const result = await apiClient.allocateCreditsToInstance(
        instanceId,
        credits,
      );

      setAllocateSuccess(
        `Successfully allocated ${result.creditsAllocated} credits. New limit: $${result.newLimitUsd.toFixed(2)}`,
      );
      setCreditsToAllocate("");
      setAllocateDialogOpen(false);

      // Refresh usage data
      loadUsage();
    } catch (err) {
      console.error("Failed to allocate credits:", err);
      setAllocateError(
        err instanceof Error ? err.message : "Failed to allocate credits",
      );
    } finally {
      setAllocating(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 4,
    }).format(amount);
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "Never";
    return new Date(dateStr).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "active":
        return "bg-emerald-100 text-emerald-700";
      case "exhausted":
        return "bg-red-100 text-red-700";
      case "disabled":
        return "bg-gray-100 text-gray-600";
      default:
        return "bg-blue-100 text-blue-700";
    }
  };

  if (!isRunning) {
    return (
      <div className="card">
        <h2 className="font-display font-bold text-base text-dark mb-4">
          API Usage & Credits
        </h2>
        <div className="text-sm text-muted text-center py-8">
          Instance must be running to view usage statistics
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-display font-bold text-base text-dark">
          API Usage & Credits
        </h2>
        <button
          onClick={() => setAllocateDialogOpen(true)}
          className="btn-primary text-xs py-2 px-4"
        >
          <span className="flex items-center gap-1.5">
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 6v6m0 0v6m0-6h6m-6 0H6"
              />
            </svg>
            Add Funds
          </span>
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
          {error}
        </div>
      )}

      {allocateSuccess && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-600">
          {allocateSuccess}
        </div>
      )}

      {loading && !usage ? (
        <div className="text-center py-8">
          <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <span className="text-sm text-muted">Loading usage data...</span>
        </div>
      ) : usage ? (
        <div className="space-y-6">
          {/* Key Info Section */}
          <div className="bg-light-gray rounded-xl p-4 space-y-3">
            {/* <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Key Name</span>
              <span className="text-sm font-medium text-dark">
                {usage.keyName}
              </span>
            </div> */}
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Model</span>
              <span className="text-sm font-medium text-dark">
                {model}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Key Hash</span>
              <span className="text-xs font-mono text-muted bg-white px-2 py-1 rounded">
                {usage.keyHash.substring(0, 12)}...
                {usage.keyHash.substring(usage.keyHash.length - 4)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Status</span>
              <span
                className={`text-xs font-bold uppercase px-2 py-1 rounded-full ${getStatusColor(usage.status)}`}
              >
                {usage.status}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Created</span>
              <span className="text-sm text-dark">
                {formatDate(usage.createdAt)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Last Synced</span>
              <span className="text-sm text-dark">
                {formatDate(usage.lastSyncedAt)}
              </span>
            </div>
          </div>

          {/* Usage Progress */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-dark">
                Credit Usage
              </span>
              <div className="flex items-center gap-2">
                {usage && (
                  <span className="text-sm font-bold text-dark">
                    {usage.percentUsed.toFixed(1)}%
                  </span>
                )}
                <button
                  onClick={loadUsage}
                  disabled={loading}
                  className="text-xs text-highlight hover:underline disabled:opacity-50 uppercase tracking-wider font-bold"
                >
                  {loading ? "Loading..." : "Refresh"}
                </button>
              </div>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2.5 mb-4">
              <div
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  usage.percentUsed >= 90
                    ? "bg-red-500"
                    : usage.percentUsed >= 70
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                }`}
                style={{ width: `${Math.min(usage.percentUsed, 100)}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white border border-border rounded-lg p-3">
                <div className="text-xs text-muted mb-1">Spending Limit</div>
                <div className="text-lg font-bold text-dark">
                  {formatCurrency(usage.limitUsd)}
                </div>
              </div>
              <div className="bg-white border border-border rounded-lg p-3">
                <div className="text-xs text-muted mb-1">Used</div>
                <div className="text-lg font-bold text-red-600">
                  {formatCurrency(usage.usageUsd)}
                </div>
                <div className="text-xs text-muted mt-1">
                  ({usage.percentUsed.toFixed(1)}%)
                </div>
              </div>
              <div className="bg-white border border-border rounded-lg p-3 col-span-2">
                <div className="text-xs text-muted mb-1">Remaining</div>
                <div className="text-lg font-bold text-emerald-600">
                  {formatCurrency(usage.remainingUsd)}
                </div>
                <div className="text-xs text-muted mt-1">
                  ≈ {Math.floor(usage.remainingUsd * 100)} credits
                </div>
              </div>
            </div>
          </div>

          {/* Warning for low credits */}
          {usage.percentUsed >= 90 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-3">
              <svg
                className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <div>
                <div className="text-sm font-medium text-red-800">
                  Low Credits Warning
                </div>
                <div className="text-xs text-red-700 mt-1">
                  Your instance has used {usage.percentUsed.toFixed(0)}% of its
                  limit. Add more funds to avoid interruption.
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-8 text-muted">
          <svg
            className="w-12 h-12 mx-auto mb-3 text-gray-200"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
            />
          </svg>
          <p className="text-sm">No usage data available</p>
        </div>
      )}

      {/* Allocate Credits Dialog */}
      <ConfirmDialog
        open={allocateDialogOpen}
        onClose={() => {
          setAllocateDialogOpen(false);
          setAllocateError(null);
          setCreditsToAllocate("");
        }}
        title="Add Funds to Instance"
        message={
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Allocate credits from your balance to increase this
              instance&apos;s API spending limit.
            </p>
            <div>
              <label className="block text-xs font-medium text-dark mb-1.5">
                Credits to Allocate (1 credit = $0.01)
              </label>
              <input
                type="number"
                value={creditsToAllocate}
                onChange={(e) => setCreditsToAllocate(e.target.value)}
                placeholder="Enter credits amount"
                className="w-full px-3 py-2 bg-white border border-border rounded-lg text-sm focus:border-highlight focus:outline-none"
                min="1"
              />
              {creditsToAllocate && (
                <div className="mt-2 text-xs text-muted">
                  = ${(parseInt(creditsToAllocate) / 100).toFixed(2)} USD
                </div>
              )}
            </div>
            {allocateError && (
              <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                {allocateError}
              </div>
            )}
          </div>
        }
        onConfirm={handleAllocate}
        confirmLabel={allocating ? "Allocating..." : "Add Funds"}
        variant="default"
        disabled={allocating || !creditsToAllocate}
      />
    </div>
  );
}
