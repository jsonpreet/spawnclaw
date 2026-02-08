'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useWallet } from '@/components/WalletProvider';
import { apiClient, Instance } from '@/lib/api';
import Link from 'next/link';

export default function Dashboard() {
  const { address, isConnected } = useWallet();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [balanceUsd, setBalanceUsd] = useState<number | null>(null);
  const [availableInstances, setAvailableInstances] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [stoppingInstance, setStoppingInstance] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Track if component is mounted for polling cleanup
  const isMountedRef = useRef(true);
  const pollingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (pollingTimeoutRef.current) {
        clearTimeout(pollingTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isConnected && address) {
      loadInstances();
      loadBalance();
    }
  }, [isConnected, address]);

  const loadBalance = async () => {
    try {
      apiClient.setToken(address!);
      const data = await apiClient.getBalance();
      if (isMountedRef.current) {
        setBalanceUsd(data.balanceUsd);
        setAvailableInstances(data.instances);
      }
    } catch (error) {
      console.error('Failed to load balance:', error);
      if (isMountedRef.current) {
        setBalanceUsd(0);
        setAvailableInstances(0);
      }
    }
  };

  const loadInstances = async () => {
    try {
      setLoading(true);
      apiClient.setToken(address!);
      const data = await apiClient.getInstances();

      if (!isMountedRef.current) return;

      setInstances(data);

      const pendingInstances = data
        .filter((i) => i.status === 'pending' || i.status === 'initializing')
        .map((i) => i.id);

      if (pendingInstances.length > 0) {
        pollInstances(pendingInstances);
      }
    } catch (error) {
      console.error('Failed to load instances:', error);
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  };

  const pollInstances = useCallback(async (ids: string[]) => {
    if (ids.length === 0 || !isMountedRef.current) return;

    pollingTimeoutRef.current = setTimeout(async () => {
      if (!isMountedRef.current) return;

      try {
        await Promise.all(ids.map((id) => apiClient.getInstanceStatus(id)));
        const currentInstances = await apiClient.getInstances();

        if (!isMountedRef.current) return;

        setInstances(currentInstances);
        const stillPending = currentInstances
          .filter((i) => i.status === 'pending' || i.status === 'initializing')
          .map((i) => i.id);
        if (stillPending.length > 0) pollInstances(stillPending);
      } catch (error) {
        console.error('Polling error:', error);
      }
    }, 3000);
  }, []);

  const stopInstance = async (id: string) => {
    if (!confirm('Are you sure you want to stop this instance?')) return;
    try {
      setStoppingInstance(id);
      await apiClient.stopInstance(id);
      await loadInstances();
    } catch (error) {
      alert('Failed to stop instance: ' + (error as Error).message);
    } finally {
      setStoppingInstance(null);
    }
  };

  // Filter instances based on search and status
  const filteredInstances = instances.filter((instance) => {
    const matchesSearch = searchQuery === '' ||
      instance.activator.toLowerCase().includes(searchQuery.toLowerCase()) ||
      instance.channel.toLowerCase().includes(searchQuery.toLowerCase()) ||
      instance.id.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'all' || instance.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const running = instances.filter((i) => i.status === 'running').length;
  const stopped = instances.filter((i) => i.status === 'stopped').length;
  const pending = instances.filter((i) => i.status === 'pending' || i.status === 'initializing').length;

  const getStatusDot = (status: string) => {
    switch (status) {
      case 'running':
        return 'bg-emerald-500';
      case 'stopped':
        return 'bg-gray-300';
      case 'pending':
      case 'initializing':
        return 'bg-amber-500';
      case 'error':
        return 'bg-red-500';
      default:
        return 'bg-gray-300';
    }
  };

  if (!isConnected) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-muted">Loading your instances...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-between gap-4 mb-8">
        <div>
          <h1 className="heading-display text-2xl md:text-3xl mb-1">Command Center</h1>
          <p className="text-muted">Your daily dashboard. Manage AI agent instances and monitor status.</p>
          {balanceUsd !== null && (
            <p className="text-sm text-muted mt-2">
              Balance: ${balanceUsd.toFixed(2)} ({availableInstances} instance{availableInstances !== 1 ? 's' : ''} available)
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {availableInstances !== null && availableInstances < 1 && (
            <Link href="/dashboard/deposit" className="btn-secondary text-sm">
              Deposit $SPAWNCLAW
            </Link>
          )}
          <Link href="/dashboard/create" className="btn-primary">
            + Create Instance
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="card p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">Running</div>
          <div className="text-2xl font-bold text-dark">{running}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">Stopped</div>
          <div className="text-2xl font-bold text-dark">{stopped}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">Pending</div>
          <div className="text-2xl font-bold text-dark">{pending}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-muted uppercase tracking-wider mb-1">Total</div>
          <div className="text-2xl font-bold text-dark">{instances.length}</div>
        </div>
      </div>

      {/* My Instances */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display font-semibold text-lg text-dark">My Instances</h2>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input text-sm max-w-[200px]"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input text-sm"
            >
              <option value="all">All Status</option>
              <option value="running">Running</option>
              <option value="stopped">Stopped</option>
              <option value="pending">Pending</option>
              <option value="error">Error</option>
            </select>
          </div>
        </div>

        {instances.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-14 h-14 rounded-xl bg-red-50 flex items-center justify-center mx-auto mb-5 text-accent font-display font-bold text-2xl">
              +
            </div>
            <h3 className="heading-display text-lg mb-2 text-dark">No instances yet</h3>
            <p className="text-muted text-sm mb-6 max-w-md mx-auto">
              Create your first AI agent instance. Choose your AI provider, configure channels, and deploy in under a minute.
            </p>
            <Link href="/dashboard/create" className="btn-primary inline-block">
              Create Your First Instance
            </Link>
          </div>
        ) : filteredInstances.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted">No instances match your search criteria.</p>
          </div>
        ) : (
          <div className="space-y-0 divide-y divide-border">
            {filteredInstances.map((instance) => (
              <div
                key={instance.id}
                className="flex items-center justify-between py-4 hover:bg-gray-50 -mx-6 px-6 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${getStatusDot(instance.status)}`} />
                  <div>
                    <div className="font-medium text-dark">{instance.activator}</div>
                    <div className="text-xs text-muted">
                      {instance.channel} • {instance.status}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-muted hidden sm:inline">
                    {new Date(instance.createdAt).toLocaleDateString()}
                  </span>
                  <Link
                    href={`/dashboard/instances/${instance.id}`}
                    className="btn-secondary text-sm"
                  >
                    View
                  </Link>
                  {instance.status === 'running' && (
                    <button
                      onClick={() => stopInstance(instance.id)}
                      disabled={stoppingInstance === instance.id}
                      className="btn-danger text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {stoppingInstance === instance.id ? (
                        <span className="flex items-center gap-2">
                          <span className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
                          Stopping...
                        </span>
                      ) : (
                        'Stop'
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
