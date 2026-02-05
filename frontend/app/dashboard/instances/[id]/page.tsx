'use client';

import { useState, useEffect } from 'react';
import { useWallet } from '@/components/WalletProvider';
import { apiClient, Instance } from '@/lib/api';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';

export default function InstanceDetails() {
  const params = useParams();
  const router = useRouter();
  const { address, isConnected } = useWallet();
  const [instance, setInstance] = useState<Instance | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(false);

  useEffect(() => {
    if (isConnected && address && params.id) {
      loadInstance();
      startStatusPolling();
    }
  }, [isConnected, address, params.id]);

  const loadInstance = async () => {
    try {
      setLoading(true);
      apiClient.setToken(address!);
      const data = await apiClient.getInstance(params.id as string);
      setInstance(data);
    } catch (error) {
      console.error('Failed to load instance:', error);
    } finally {
      setLoading(false);
    }
  };

  const startStatusPolling = () => {
    const poll = async () => {
      try {
        setStatusLoading(true);
        apiClient.setToken(address!);
        const statusData = await apiClient.getInstanceStatus(params.id as string);
        setInstance(prev => prev ? { ...prev, status: statusData.status } : null);

        if (statusData.status === 'running' || statusData.status === 'stopped' || statusData.status === 'error') {
          return;
        }

        setTimeout(poll, 3000);
      } catch (error) {
        console.error('Polling failed:', error);
      } finally {
        setStatusLoading(false);
      }
    };

    poll();
  };

  const stopInstance = async () => {
    if (!confirm('Are you sure you want to stop this instance?')) return;

    try {
      await apiClient.stopInstance(params.id as string);
      await loadInstance();
    } catch (error) {
      alert('Failed to stop instance: ' + (error as Error).message);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'running':
        return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
      case 'stopped':
        return 'bg-gray-100 text-muted border border-border';
      case 'pending':
      case 'initializing':
        return 'bg-amber-500/20 text-amber-400 border border-amber-500/30';
      case 'error':
        return 'bg-red-500/20 text-red-400 border border-red-500/30';
      default:
        return 'bg-gray-100 text-muted border border-border';
    }
  };

  if (!isConnected) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="heading-display text-xl mb-3 text-dark">Connect Your Wallet</h2>
          <p className="text-muted mb-6">
            Please connect your crypto wallet to access instance details
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-muted">Loading instance details...</p>
        </div>
      </div>
    );
  }

  if (!instance) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="heading-display text-xl mb-3 text-dark">Instance Not Found</h2>
          <p className="text-muted mb-6">
            The instance you're looking for doesn't exist or you don't have access to it.
          </p>
          <Link href="/dashboard" className="btn-primary">
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-10 px-4">
      <div className="mb-10">
        <Link href="/dashboard" className="text-muted hover:text-dark mb-6 inline-block text-sm font-medium transition-colors">
          ← Back to Dashboard
        </Link>
        <div className="flex justify-between items-start">
          <div>
            <h1 className="heading-display text-3xl mb-2 text-dark">{instance.activator}</h1>
            <div className="flex items-center gap-3">
              <span className={`px-3 py-1.5 rounded-lg text-sm font-medium ${getStatusBadge(instance.status)}`}>
                {instance.status}
              </span>
              {statusLoading && (
                <span className="text-sm text-muted">Updating status...</span>
              )}
            </div>
          </div>
          {instance.status === 'running' && (
            <button onClick={stopInstance} className="btn-danger">
              Stop Instance
            </button>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-6">
          <div className="card">
            <h2 className="font-display font-semibold text-lg mb-4 text-dark">Instance Information</h2>
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-muted mb-1">Instance ID</div>
                <div className="font-mono text-dark">{instance.id}</div>
              </div>
              <div>
                <div className="text-muted mb-1">Activator</div>
                <div className="text-dark capitalize">{instance.activator}</div>
              </div>
              <div>
                <div className="text-muted mb-1">Channel</div>
                <div className="text-dark capitalize">{instance.channel}</div>
              </div>
              <div>
                <div className="text-muted mb-1">Gateway Endpoint</div>
                <div className="font-mono text-dark text-xs break-all">{instance.gatewayEndpoint}</div>
              </div>
              <div>
                <div className="text-muted mb-1">Created</div>
                <div className="text-dark">{new Date(instance.createdAt).toLocaleString()}</div>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="font-display font-semibold text-lg mb-4 text-dark">Resource Usage</h2>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-1.5 text-sm">
                  <span className="text-muted">Memory</span>
                  <span className="text-dark">{instance.memory || '512 MB'}</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-accent h-2 rounded-full" style={{ width: '50%' }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1.5 text-sm">
                  <span className="text-muted">CPU</span>
                  <span className="text-dark">{instance.cpus || '1 Core'}</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-accent/70 h-2 rounded-full" style={{ width: '30%' }} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <h2 className="font-display font-semibold text-lg mb-4 text-dark">Quick Actions</h2>
            <div className="space-y-3">
              <a
                href={instance.gatewayEndpoint}
                target="_blank"
                rel="noopener noreferrer"
                className="block btn-primary text-center py-2.5"
              >
                Open Gateway UI
              </a>
              <button
                onClick={() => router.push(`/dashboard/instances/${instance.id}`)}
                className="block w-full btn-secondary text-center py-2.5"
              >
                View Configuration
              </button>
              <button
                onClick={() => router.push(`/dashboard/instances/${instance.id}/logs`)}
                className="block w-full bg-gray-50 hover:bg-gray-100 border border-border text-dark font-medium py-2.5 px-4 rounded-lg transition-colors text-center"
              >
                View Logs
              </button>
            </div>
          </div>

          <div className="card">
            <h2 className="font-display font-semibold text-lg mb-4 text-dark">Channel Configuration</h2>
            <div className="space-y-3">
              <div>
                <div className="text-muted text-sm mb-1">Channel Type</div>
                <div className="text-dark capitalize">{instance.channel}</div>
              </div>
              {instance.channel === 'telegram' && (
                <div>
                  <div className="text-muted text-sm mb-1">Status</div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-emerald-500 rounded-full" />
                    <span className="text-dark">Connected</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h2 className="font-display font-semibold text-lg mb-4 text-dark">Support</h2>
            <div className="space-y-2 text-sm">
              <p className="text-muted">
                Need help? Check the documentation or contact support.
              </p>
              <a
                href="https://docs.openclaw.ai"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:text-accent-hover transition-colors"
              >
                OpenClaw Docs →
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
