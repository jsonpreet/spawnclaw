'use client';

import { useState, useEffect } from 'react';
import { adminApi } from '@/lib/admin-api';

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:6702';

export default function CreateInstanceModal({ onClose, onCreated }: Props) {
  const [walletAddress, setWalletAddress] = useState('');
  const [channels, setChannels] = useState<any[]>([]);
  const [aiProviders, setAiProviders] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [selectedChannel, setSelectedChannel] = useState('');
  const [channelConfig, setChannelConfig] = useState<Record<string, string>>({});
  const [selectedAiProvider, setSelectedAiProvider] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [selectedProvider, setSelectedProvider] = useState('');
  const [activator, setActivator] = useState('general');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [skipCharge, setSkipCharge] = useState(false);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      const [ch, ai, vps, usersList] = await Promise.all([
        adminApi.getChannels(),
        adminApi.getAiProviders(),
        adminApi.getProviders(),
        adminApi.getUsers(),
      ]);
      setUsers(usersList || []);
      // Filter to only enabled items
      const enabledChannels = ch.filter((c: any) => c.enabled);
      const enabledAi = ai.filter((a: any) => a.enabled);
      const enabledVps = vps.filter((v: any) => v.enabled);

      setChannels(enabledChannels);
      setAiProviders(enabledAi);
      setProviders(enabledVps);

      if (enabledChannels.length > 0) setSelectedChannel(enabledChannels[0].id);
      if (enabledAi.length > 0) {
        setSelectedAiProvider(enabledAi[0].id);
        const models = typeof enabledAi[0].models === 'string'
          ? JSON.parse(enabledAi[0].models || '[]')
          : (enabledAi[0].models || []);
        if (models.length > 0) setSelectedModel(typeof models[0] === 'string' ? models[0] : models[0].id || models[0]);
      }
      if (enabledVps.length > 0) setSelectedProvider(enabledVps[0].id);
    } catch (err) {
      console.error('Failed to load config:', err);
    } finally {
      setLoading(false);
    }
  };

  const currentChannel = channels.find(c => c.id === selectedChannel);
  const configSchema: { key: string; label: string; type: string; placeholder?: string }[] =
    currentChannel
      ? (Array.isArray(currentChannel.config_schema)
          ? currentChannel.config_schema
          : JSON.parse(currentChannel.config_schema || '[]'))
      : [];

  const currentAiProvider = aiProviders.find(p => p.id === selectedAiProvider);
  const availableModels: string[] = currentAiProvider
    ? (typeof currentAiProvider.models === 'string'
        ? JSON.parse(currentAiProvider.models || '[]')
        : (currentAiProvider.models || []))
      .map((m: any) => typeof m === 'string' ? m : m.id || m)
    : [];

  const missingConfig = channels.length === 0 || providers.length === 0;

  const effectiveWallet = selectedUserId
    ? (users.find(u => u.id === selectedUserId)?.wallet_address || walletAddress)
    : walletAddress;

  const handleCreate = async () => {
    const wallet = effectiveWallet?.trim();
    if (!wallet) {
      setError('Select a user or enter a wallet address');
      return;
    }
    if (!selectedChannel) {
      setError('Select a channel');
      return;
    }
    if (!selectedProvider) {
      setError('Select a VPS server');
      return;
    }

    setCreating(true);
    setError('');
    try {
      if (skipCharge) {
        await adminApi.createInstanceForUser({
          userId: selectedUserId || undefined,
          walletAddress: selectedUserId ? undefined : wallet,
          skipCharge: true,
          channel: selectedChannel,
          channelConfig,
          activator,
          selectedModels: selectedModel ? [selectedModel] : [],
        });
      } else {
        const res = await fetch(`${API_URL}/api/instances/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${wallet}`,
          },
          body: JSON.stringify({
            channel: selectedChannel,
            channelConfig,
            activator,
            selectedModels: selectedModel ? [selectedModel] : [],
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || `Failed: ${res.status}`);
        }
      }
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display font-bold text-lg text-dark">Create Instance</h2>
            <p className="text-xs text-muted">Create an instance for any user wallet</p>
          </div>
          <button onClick={onClose} className="text-muted hover:text-dark transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl p-3 mb-4">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
          </div>
        ) : missingConfig ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
            <p className="text-sm font-medium text-amber-800">Configuration required before creating instances:</p>
            <div className="space-y-2">
              {providers.length === 0 && (
                <div className="flex items-start gap-2.5 text-sm text-amber-700">
                  <span className="text-red-500 mt-0.5 shrink-0">&#10005;</span>
                  <p>No enabled VPS servers. Go to <span className="font-semibold">Servers</span> and add/enable one.</p>
                </div>
              )}
              {channels.length === 0 && (
                <div className="flex items-start gap-2.5 text-sm text-amber-700">
                  <span className="text-red-500 mt-0.5 shrink-0">&#10005;</span>
                  <p>No enabled channels. Go to <span className="font-semibold">Channels</span> and enable at least one.</p>
                </div>
              )}
              {aiProviders.length === 0 && (
                <div className="flex items-start gap-2.5 text-sm text-amber-700">
                  <span className="text-amber-500 mt-0.5 shrink-0">&#9888;</span>
                  <p>No enabled AI providers. Go to <span className="font-semibold">AI Providers</span> to configure one.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Assign to user */}
            <div>
              <label className="text-xs text-muted block mb-1">Assign to user</label>
              <div className="relative mb-2">
                <select
                  value={selectedUserId}
                  onChange={e => {
                    setSelectedUserId(e.target.value);
                    const u = users.find(u => u.id === e.target.value);
                    if (u?.wallet_address) setWalletAddress(u.wallet_address);
                  }}
                  className="appearance-none w-full bg-white border border-border rounded-xl px-4 py-3 pr-9 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight cursor-pointer"
                >
                  <option value="">— Select user or enter wallet below —</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>
                      {(u.wallet_address || '').slice(0, 10)}...{(u.wallet_address || '').slice(-6)} ({u.instance_count ?? 0} instances)
                    </option>
                  ))}
                </select>
                <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </div>
              <input
                type="text"
                value={walletAddress}
                onChange={e => {
                  setWalletAddress(e.target.value);
                  if (e.target.value) setSelectedUserId('');
                }}
                placeholder="Or enter wallet address (0x...)"
                className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
              />
            </div>

            {/* Create without charging (admin) */}
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={skipCharge}
                onChange={e => setSkipCharge(e.target.checked)}
                className="w-4 h-4 rounded border-border text-highlight focus:ring-highlight"
              />
              <span className="text-sm text-dark">Create without charging user (instance assigned to user, no balance deduction)</span>
            </label>

            {/* Activator */}
            <div>
              <label className="text-xs text-muted block mb-1">Activator Name</label>
              <input
                type="text"
                value={activator}
                onChange={e => setActivator(e.target.value)}
                placeholder="general"
                className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
              />
            </div>

            {/* VPS Provider */}
            <div>
              <label className="text-xs text-muted block mb-1">VPS Provider</label>
              <div className="relative">
                <select
                  value={selectedProvider}
                  onChange={e => setSelectedProvider(e.target.value)}
                  className="appearance-none w-full bg-white border border-border rounded-xl px-4 py-3 pr-9 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight cursor-pointer"
                >
                  {providers.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.region || 'default'})
                    </option>
                  ))}
                </select>
                <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </div>
            </div>

            {/* Channel */}
            <div>
              <label className="text-xs text-muted block mb-1">Channel</label>
              <div className="relative">
                <select
                  value={selectedChannel}
                  onChange={e => {
                    setSelectedChannel(e.target.value);
                    setChannelConfig({});
                  }}
                  className="appearance-none w-full bg-white border border-border rounded-xl px-4 py-3 pr-9 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight cursor-pointer"
                >
                  {channels.map(c => (
                    <option key={c.id} value={c.id}>{c.icon || ''} {c.name}</option>
                  ))}
                </select>
                <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </div>
            </div>

            {/* Channel Config Fields */}
            {configSchema.length > 0 && (
              <div className="space-y-3 bg-light-gray border border-border rounded-xl p-4">
                <p className="text-xs text-muted font-medium uppercase tracking-wider">Channel Configuration</p>
                {configSchema.map(field => (
                  <div key={field.key}>
                    <label className="text-xs text-muted block mb-1">{field.label}</label>
                    <input
                      type={field.type === 'password' ? 'password' : 'text'}
                      value={channelConfig[field.key] || ''}
                      onChange={e => setChannelConfig({ ...channelConfig, [field.key]: e.target.value })}
                      placeholder={field.placeholder || ''}
                      className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* AI Provider + Model */}
            {aiProviders.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted block mb-1">AI Provider</label>
                  <div className="relative">
                    <select
                      value={selectedAiProvider}
                      onChange={e => {
                        setSelectedAiProvider(e.target.value);
                        const prov = aiProviders.find(p => p.id === e.target.value);
                        const models = prov
                          ? (typeof prov.models === 'string' ? JSON.parse(prov.models || '[]') : (prov.models || []))
                              .map((m: any) => typeof m === 'string' ? m : m.id || m)
                          : [];
                        setSelectedModel(models[0] || '');
                      }}
                      className="appearance-none w-full bg-white border border-border rounded-xl px-4 py-3 pr-9 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight cursor-pointer"
                    >
                      {aiProviders.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                    </svg>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">Model</label>
                  <div className="relative">
                    <select
                      value={selectedModel}
                      onChange={e => setSelectedModel(e.target.value)}
                      className="appearance-none w-full bg-white border border-border rounded-xl px-4 py-3 pr-9 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight cursor-pointer"
                    >
                      {availableModels.length === 0 && <option value="">No models</option>}
                      {availableModels.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                    </svg>
                  </div>
                </div>
              </div>
            )}
            {aiProviders.length === 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-xs text-amber-700">No AI providers enabled. The instance will use the default AI configuration.</p>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-muted hover:text-dark transition-all duration-300"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={creating || loading || missingConfig}
            className="bg-highlight hover:bg-highlight-hover text-white rounded-full font-bold text-sm px-6 py-2 transition-all duration-300 disabled:opacity-50"
          >
            {creating ? 'Creating...' : 'Create Instance'}
          </button>
        </div>
      </div>
    </div>
  );
}
