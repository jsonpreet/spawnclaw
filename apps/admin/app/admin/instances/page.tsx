'use client';

import { useState, useEffect } from 'react';
import { adminApi } from '@/lib/admin-api';
import CreateInstanceModal from '@/components/CreateInstanceModal';

export default function InstancesPage() {
  const [instances, setInstances] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [stoppingId, setStoppingId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    loadInstances();
  }, []);

  const loadInstances = async () => {
    try {
      const data = await adminApi.getInstances();
      setInstances(data);
    } catch (err) {
      console.error('Failed to load instances:', err);
    } finally {
      setLoading(false);
    }
  };

  const stopInstance = async (id: string) => {
    if (!confirm('Stop this instance?')) return;
    setStoppingId(id);
    try {
      await adminApi.stopInstance(id);
      await loadInstances();
    } catch (err) {
      alert('Failed: ' + (err as Error).message);
    } finally {
      setStoppingId(null);
    }
  };

  const filtered = instances.filter((i) => {
    const matchStatus = statusFilter === 'all' || i.status === statusFilter;
    const matchSearch = search === '' ||
      i.id?.toLowerCase().includes(search.toLowerCase()) ||
      i.wallet_address?.toLowerCase().includes(search.toLowerCase()) ||
      i.activator?.toLowerCase().includes(search.toLowerCase()) ||
      i.channel?.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  const statusDot = (s: string) => {
    switch (s) {
      case 'running': return 'bg-emerald-500';
      case 'stopped': return 'bg-gray-500';
      case 'pending': case 'initializing': return 'bg-amber-500';
      case 'error': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const running = instances.filter(i => i.status === 'running').length;
  const stopped = instances.filter(i => i.status === 'stopped').length;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark">Instances</h1>
          <p className="text-muted text-sm mt-1">
            {instances.length} total &middot; {running} running &middot; {stopped} stopped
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
          placeholder="Search by ID, wallet, activator..."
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
            <option value="pending">Pending</option>
            <option value="error">Error</option>
          </select>
          <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
          </svg>
        </div>
      </div>

      <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted text-xs uppercase tracking-wider">
              <th className="px-5 py-3">Status</th>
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
              <tr key={inst.id} className="border-b border-border last:border-0 hover:bg-light-gray transition-colors">
                <td className="px-5 py-3.5">
                  <span className="inline-flex items-center gap-1.5 text-xs text-dark">
                    <span className={`w-2 h-2 rounded-full ${statusDot(inst.status)}`} />
                    {inst.status}
                  </span>
                </td>
                <td className="px-5 py-3.5 font-medium text-dark">{inst.activator}</td>
                <td className="px-5 py-3.5 text-muted">{inst.channel}</td>
                <td className="px-5 py-3.5">
                  <span className="font-mono text-xs text-muted">
                    {inst.wallet_address?.slice(0, 6)}...{inst.wallet_address?.slice(-4)}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-muted text-xs">{inst.provider_id || '-'}</td>
                <td className="px-5 py-3.5 text-muted text-xs">
                  {inst.created_at ? new Date(inst.created_at).toLocaleDateString() : '-'}
                </td>
                <td className="px-5 py-3.5 text-right">
                  {inst.status === 'running' && (
                    <button
                      onClick={() => stopInstance(inst.id)}
                      disabled={stoppingId === inst.id}
                      className="text-xs px-3 py-1.5 rounded-md font-medium bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                    >
                      {stoppingId === inst.id ? 'Stopping...' : 'Stop'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-muted">
                  {search || statusFilter !== 'all' ? 'No instances match your filters.' : 'No instances yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {showCreateModal && (
        <CreateInstanceModal
          onClose={() => setShowCreateModal(false)}
          onCreated={() => {
            setShowCreateModal(false);
            loadInstances();
          }}
        />
      )}
    </div>
  );
}
