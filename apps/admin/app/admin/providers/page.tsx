'use client';

import { useState, useEffect } from 'react';
import { adminApi } from '@/lib/admin-api';
import ProvisioningModal from '@/components/ProvisioningModal';

interface ProviderForm {
  id: string;
  name: string;
  vpsIp: string;
  secret: string;
  region: string;
  maxInstances: number;
  priority: number;
}

const emptyForm: ProviderForm = {
  id: '',
  name: '',
  vpsIp: '',
  secret: '',
  region: 'default',
  maxInstances: 50,
  priority: 5,
};

export default function ProvidersPage() {
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProviderForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [provisioningId, setProvisioningId] = useState<string | null>(null);
  const [provisionAfterAdd, setProvisionAfterAdd] = useState(true);
  // SSH fields for inline provisioning
  const [sshPort, setSshPort] = useState('22');
  const [sshUsername, setSshUsername] = useState('root');
  const [sshAuthMethod, setSshAuthMethod] = useState<'password' | 'key'>('password');
  const [sshPassword, setSshPassword] = useState('');
  const [sshPrivateKey, setSshPrivateKey] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [githubToken, setGithubToken] = useState('');

  useEffect(() => {
    loadProviders();
  }, []);

  const loadProviders = async () => {
    try {
      const data = await adminApi.getProviders();
      setProviders(data);
    } catch (err) {
      console.error('Failed to load providers:', err);
    } finally {
      setLoading(false);
    }
  };

  const openAddForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError('');
    setProvisionAfterAdd(true);
    setSshPort('22');
    setSshUsername('root');
    setSshAuthMethod('password');
    setSshPassword('');
    setSshPrivateKey('');
    setRepoUrl('');
    setGithubToken('');
    setShowForm(true);
  };

  const openEditForm = (p: any) => {
    // Extract IP from URL for editing
    let vpsIp = '';
    try {
      const u = new URL(p.url);
      vpsIp = u.hostname;
    } catch {
      vpsIp = p.url || '';
    }
    setForm({
      id: p.id,
      name: p.name,
      vpsIp,
      secret: p.secret || '',
      region: p.region || 'default',
      maxInstances: p.max_instances || 50,
      priority: p.priority || 5,
    });
    setEditingId(p.id);
    setError('');
    setProvisionAfterAdd(false);
    setShowForm(true);
  };

  const saveProvider = async () => {
    if (!form.id || !form.name || !form.vpsIp || !form.secret) {
      setError('ID, name, VPS IP, and secret are required.');
      return;
    }
    if (provisionAfterAdd && !editingId) {
      if (sshAuthMethod === 'password' && !sshPassword) {
        setError('SSH password is required for provisioning.');
        return;
      }
      if (sshAuthMethod === 'key' && !sshPrivateKey) {
        setError('SSH private key is required for provisioning.');
        return;
      }
    }

    setSaving(true);
    setError('');
    try {
      const url = `http://${form.vpsIp}:4000`;
      if (editingId) {
        await adminApi.updateProvider(editingId, {
          name: form.name,
          url,
          secret: form.secret,
          region: form.region,
          maxInstances: form.maxInstances,
          priority: form.priority,
        });
        setShowForm(false);
        await loadProviders();
      } else {
        await adminApi.createProvider({
          ...form,
          url,
        });
        setShowForm(false);
        await loadProviders();

        // Auto-open provisioning if checked
        if (provisionAfterAdd) {
          // Small delay to let state update
          setTimeout(() => setProvisioningId(form.id), 100);
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deleteProvider = async (id: string) => {
    if (!confirm(`Delete provider "${id}"? This cannot be undone.`)) return;
    try {
      await adminApi.deleteProvider(id);
      await loadProviders();
    } catch (err) {
      alert('Failed: ' + (err as Error).message);
    }
  };

  const toggleEnabled = async (p: any) => {
    try {
      await adminApi.toggleProvider(p.id, !p.enabled);
      await loadProviders();
    } catch (err) {
      alert('Failed: ' + (err as Error).message);
    }
  };

  const healthDot = (status: string) => {
    switch (status) {
      case 'healthy': return 'bg-emerald-500';
      case 'degraded': return 'bg-amber-500';
      default: return 'bg-red-500';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl">Providers</h1>
          <p className="text-gray-400 text-sm mt-1">Manage your VPS Docker providers.</p>
        </div>
        <button
          onClick={openAddForm}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors"
        >
          + Add Provider
        </button>
      </div>

      {/* Add/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-[#12121a] border border-[#2a2a3a] rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h2 className="font-display font-semibold text-lg mb-4">
              {editingId ? 'Edit Provider' : 'Add Provider'}
            </h2>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg p-3 mb-4">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-400 block mb-1">ID</label>
                  <input
                    type="text"
                    value={form.id}
                    onChange={(e) => setForm({ ...form, id: e.target.value })}
                    disabled={!!editingId}
                    placeholder="vps-us-1"
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="US East VPS"
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">VPS IP Address</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={form.vpsIp}
                    onChange={(e) => setForm({ ...form, vpsIp: e.target.value })}
                    placeholder="167.71.0.1"
                    className="flex-1 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                  />
                  <span className="text-xs text-gray-500 whitespace-nowrap">:4000</span>
                </div>
                {form.vpsIp && (
                  <p className="text-xs text-gray-500 mt-1">
                    URL: http://{form.vpsIp}:4000
                  </p>
                )}
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">Secret</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.secret}
                    onChange={(e) => setForm({ ...form, secret: e.target.value })}
                    placeholder="spawn-agent secret"
                    className="flex-1 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                  />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, secret: crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 16) })}
                    className="px-3 py-2 bg-[#2a2a3a] hover:bg-[#3a3a4a] text-gray-300 rounded-lg text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    Generate
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Region</label>
                  <input
                    type="text"
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Max Instances</label>
                  <input
                    type="number"
                    value={form.maxInstances}
                    onChange={(e) => setForm({ ...form, maxInstances: Number(e.target.value) })}
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400 block mb-1">Priority</label>
                  <input
                    type="number"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              {/* Provision toggle - only for new providers */}
              {!editingId && (
                <>
                  <div className="border-t border-[#2a2a3a] pt-3 mt-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <button
                        type="button"
                        onClick={() => setProvisionAfterAdd(!provisionAfterAdd)}
                        className={`w-9 h-5 rounded-full transition-colors relative ${
                          provisionAfterAdd ? 'bg-red-600' : 'bg-[#2a2a3a]'
                        }`}
                      >
                        <span className={`block w-3.5 h-3.5 rounded-full bg-white absolute top-[3px] transition-transform ${
                          provisionAfterAdd ? 'translate-x-[18px]' : 'translate-x-[3px]'
                        }`} />
                      </button>
                      <div>
                        <span className="text-sm text-white">Auto-provision this VPS</span>
                        <p className="text-xs text-gray-500">Install Docker, Node.js, spawn-agent via SSH after adding</p>
                      </div>
                    </label>
                  </div>

                  {provisionAfterAdd && (
                    <div className="space-y-3 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg p-4">
                      <p className="text-xs text-gray-400 font-medium uppercase tracking-wider">SSH Credentials</p>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs text-gray-400 block mb-1">SSH Port</label>
                          <input
                            type="number"
                            value={sshPort}
                            onChange={(e) => setSshPort(e.target.value)}
                            className="w-full bg-[#12121a] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-600"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-gray-400 block mb-1">Username</label>
                          <input
                            type="text"
                            value={sshUsername}
                            onChange={(e) => setSshUsername(e.target.value)}
                            placeholder="root"
                            className="w-full bg-[#12121a] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-gray-400 block mb-1">Authentication</label>
                        <div className="flex gap-2 mb-2">
                          <button
                            type="button"
                            onClick={() => setSshAuthMethod('password')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                              sshAuthMethod === 'password'
                                ? 'bg-red-600 text-white'
                                : 'bg-[#2a2a3a] text-gray-400 hover:text-white'
                            }`}
                          >
                            Password
                          </button>
                          <button
                            type="button"
                            onClick={() => setSshAuthMethod('key')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                              sshAuthMethod === 'key'
                                ? 'bg-red-600 text-white'
                                : 'bg-[#2a2a3a] text-gray-400 hover:text-white'
                            }`}
                          >
                            SSH Key
                          </button>
                        </div>
                        {sshAuthMethod === 'password' ? (
                          <input
                            type="password"
                            value={sshPassword}
                            onChange={(e) => setSshPassword(e.target.value)}
                            placeholder="SSH password"
                            className="w-full bg-[#12121a] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                          />
                        ) : (
                          <textarea
                            value={sshPrivateKey}
                            onChange={(e) => setSshPrivateKey(e.target.value)}
                            placeholder={"-----BEGIN OPENSSH PRIVATE KEY-----\n..."}
                            rows={4}
                            className="w-full bg-[#12121a] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600 font-mono text-xs"
                          />
                        )}
                      </div>

                      <div>
                        <label className="text-xs text-gray-400 block mb-1">Git Repo URL</label>
                        <input
                          type="text"
                          value={repoUrl}
                          onChange={(e) => setRepoUrl(e.target.value)}
                          placeholder="https://github.com/your-org/spawnclaw.git"
                          className="w-full bg-[#12121a] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                        />
                      </div>

                      <div>
                        <label className="text-xs text-gray-400 block mb-1">GitHub Token <span className="text-gray-500">(required for private repos)</span></label>
                        <input
                          type="password"
                          value={githubToken}
                          onChange={(e) => setGithubToken(e.target.value)}
                          placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                          className="w-full bg-[#12121a] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Generate at GitHub → Settings → Developer Settings → Personal Access Tokens → Fine-grained. Needs "Contents" read access.
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveProvider}
                disabled={saving}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId ? 'Save Changes' : provisionAfterAdd ? 'Add & Provision' : 'Add Provider'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Provider Cards */}
      {providers.length === 0 ? (
        <div className="bg-[#12121a] border border-[#2a2a3a] rounded-xl p-12 text-center">
          <p className="text-gray-400 mb-4">No providers configured yet.</p>
          <button
            onClick={openAddForm}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors"
          >
            Add Your First Provider
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {providers.map((p: any) => (
            <div key={p.id} className="bg-[#12121a] border border-[#2a2a3a] rounded-xl p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`w-3 h-3 rounded-full ${healthDot(p.liveStatus)}`} />
                  <div>
                    <h3 className="font-medium">{p.name}</h3>
                    <p className="text-xs text-gray-400 font-mono">{p.id}</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleEnabled(p)}
                  className={`text-xs px-2.5 py-1 rounded-md font-medium transition-colors ${
                    p.enabled
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-gray-500/10 text-gray-400'
                  }`}
                >
                  {p.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs mb-4">
                <div className="text-gray-400">URL</div>
                <div className="truncate">{p.url}</div>
                <div className="text-gray-400">Region</div>
                <div>{p.region}</div>
                <div className="text-gray-400">Priority</div>
                <div>{p.priority}</div>
                <div className="text-gray-400">Max Instances</div>
                <div>{p.max_instances}</div>
                <div className="text-gray-400">Health</div>
                <div className="capitalize">{p.liveStatus || 'unknown'}</div>
              </div>

              <div className="flex gap-2 border-t border-[#2a2a3a] pt-3">
                <button
                  onClick={() => setProvisioningId(p.id)}
                  className="text-xs px-3 py-1.5 rounded-md text-amber-400 hover:bg-amber-500/10 transition-colors"
                >
                  Provision
                </button>
                <button
                  onClick={() => openEditForm(p)}
                  className="text-xs px-3 py-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                >
                  Edit
                </button>
                <button
                  onClick={() => deleteProvider(p.id)}
                  className="text-xs px-3 py-1.5 rounded-md text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Provisioning Modal */}
      {provisioningId && (
        <ProvisioningModal
          providerId={provisioningId}
          providerUrl={providers.find((p) => p.id === provisioningId)?.url}
          initialSsh={
            // Pass SSH creds if we just added with provision toggle on
            sshPassword || sshPrivateKey ? {
              host: form.vpsIp,
              port: parseInt(sshPort) || 22,
              username: sshUsername || 'root',
              password: sshAuthMethod === 'password' ? sshPassword : undefined,
              privateKey: sshAuthMethod === 'key' ? sshPrivateKey : undefined,
              repoUrl: repoUrl || undefined,
              githubToken: githubToken || undefined,
            } : undefined
          }
          onClose={() => {
            setProvisioningId(null);
            // Clear SSH creds after closing
            setSshPassword('');
            setSshPrivateKey('');
          }}
        />
      )}
    </div>
  );
}
