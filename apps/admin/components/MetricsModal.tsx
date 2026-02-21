'use client';

import { useState, useEffect, useRef } from 'react';
import { adminApi } from '@/lib/admin-api';

interface MetricsData {
  cpu: { usage_percent: number; cores: number };
  memory: { used_mb: number; total_mb: number; usage_percent: number };
  disk: { used_gb: number; total_gb: number; usage_percent: number };
  containers: { running: number; stopped: number; total: number };
  uptime_seconds: number;
  timestamp: string;
}

interface Props {
  providerId: string;
  providerName: string;
  onClose: () => void;
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function ProgressBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-3 bg-light-gray rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-700 ${color}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function barColor(pct: number): string {
  if (pct >= 90) return 'bg-red-500';
  if (pct >= 70) return 'bg-amber-500';
  return 'bg-brand-green';
}

export default function MetricsModal({ providerId, providerName, onClose }: Props) {
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchMetrics = async () => {
    try {
      const data = await adminApi.getProviderMetrics(providerId);
      setMetrics(data);
      setError('');
    } catch (err) {
      const msg = (err as Error).message;
      // Stop polling on persistent errors (agent not updated, unreachable)
      if (msg.includes('404') || msg.includes('502') || msg.includes('Failed to fetch')) {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      }
      if (msg.includes('404')) {
        setError('Spawn agent does not have the /metrics endpoint. Redeploy the spawn-agent with the latest code to enable metrics.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
    intervalRef.current = setInterval(fetchMetrics, 5000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [providerId]);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white border border-border rounded-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display font-bold text-lg text-dark">{providerName}</h2>
            <p className="text-xs text-muted">Live server metrics (auto-refresh 5s)</p>
          </div>
          <button onClick={onClose} className="text-muted hover:text-dark transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {loading && !metrics ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-4">
            {error}
          </div>
        ) : metrics ? (
          <div className="space-y-5">
            {/* CPU */}
            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-muted font-medium">CPU</span>
                <span className="text-dark font-medium">{metrics.cpu.usage_percent.toFixed(1)}% <span className="text-muted font-normal">/ {metrics.cpu.cores} cores</span></span>
              </div>
              <ProgressBar value={metrics.cpu.usage_percent} max={100} color={barColor(metrics.cpu.usage_percent)} />
            </div>

            {/* Memory */}
            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-muted font-medium">Memory</span>
                <span className="text-dark font-medium">
                  {(metrics.memory.used_mb / 1024).toFixed(1)} GB
                  <span className="text-muted font-normal"> / {(metrics.memory.total_mb / 1024).toFixed(1)} GB</span>
                </span>
              </div>
              <ProgressBar value={metrics.memory.used_mb} max={metrics.memory.total_mb} color={barColor(metrics.memory.usage_percent)} />
            </div>

            {/* Disk */}
            <div>
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-muted font-medium">Disk</span>
                <span className="text-dark font-medium">
                  {metrics.disk.used_gb} GB
                  <span className="text-muted font-normal"> / {metrics.disk.total_gb} GB</span>
                </span>
              </div>
              <ProgressBar value={metrics.disk.used_gb} max={metrics.disk.total_gb} color={barColor(metrics.disk.usage_percent)} />
            </div>

            {/* Containers (live Docker on this server) + Uptime */}
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-border">
              <div className="bg-light-gray rounded-xl p-3">
                <div className="text-xs text-muted mb-1">Containers (Docker on this server)</div>
                <div className="text-lg font-bold text-dark">
                  {metrics.containers.running}
                  <span className="text-sm font-normal text-muted"> / {metrics.containers.total}</span>
                </div>
                <div className="text-xs text-muted">{metrics.containers.stopped} stopped</div>
              </div>
              <div className="bg-light-gray rounded-xl p-3">
                <div className="text-xs text-muted mb-1">Uptime</div>
                <div className="text-lg font-bold text-dark">{formatUptime(metrics.uptime_seconds)}</div>
                <div className="text-xs text-muted">{new Date(metrics.timestamp).toLocaleTimeString()}</div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
