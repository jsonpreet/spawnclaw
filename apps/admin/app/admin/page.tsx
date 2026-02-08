'use client';

import { useState, useEffect } from 'react';
import { adminApi } from '@/lib/admin-api';

interface Stats {
  totalUsers: number;
  totalInstances: number;
  runningInstances: number;
  stoppedInstances: number;
  totalDepositsUsd: number;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [s, p] = await Promise.all([
        adminApi.getStats(),
        adminApi.getProviders(),
      ]);
      setStats(s);
      setProviders(p);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const statCards = [
    { label: 'Total Users', value: stats?.totalUsers ?? 0, color: 'text-blue-400' },
    { label: 'Running Instances', value: stats?.runningInstances ?? 0, color: 'text-emerald-400' },
    { label: 'Stopped Instances', value: stats?.stoppedInstances ?? 0, color: 'text-gray-400' },
    { label: 'Total Deposits', value: `$${(stats?.totalDepositsUsd ?? 0).toFixed(2)}`, color: 'text-amber-400' },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-display font-bold text-2xl text-white">Dashboard</h1>
        <p className="text-gray-400 text-sm mt-1">Overview of your SpawnClaw infrastructure.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map((card) => (
          <div key={card.label} className="bg-[#12121a] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-xs text-gray-400 uppercase tracking-wider mb-2">{card.label}</div>
            <div className={`text-2xl font-bold ${card.color}`}>{card.value}</div>
          </div>
        ))}
      </div>

      <div className="bg-[#12121a] border border-[#2a2a3a] rounded-xl p-6">
        <h2 className="font-display font-semibold text-lg text-white mb-4">Provider Health</h2>
        {providers.length === 0 ? (
          <p className="text-gray-400 text-sm">No providers configured. Add one in the Providers page.</p>
        ) : (
          <div className="space-y-3">
            {providers.map((p: any) => (
              <div key={p.id} className="flex items-center justify-between py-3 border-b border-[#2a2a3a] last:border-0">
                <div className="flex items-center gap-3">
                  <div className={`w-2.5 h-2.5 rounded-full ${
                    p.liveStatus === 'healthy' ? 'bg-emerald-500' :
                    p.liveStatus === 'degraded' ? 'bg-amber-500' : 'bg-red-500'
                  }`} />
                  <div>
                    <div className="font-medium text-sm text-white">{p.name}</div>
                    <div className="text-xs text-gray-400">{p.region} &middot; {p.url}</div>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-gray-400">
                  <span>Priority: {p.priority}</span>
                  <span>{p.enabled ? 'Enabled' : 'Disabled'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
