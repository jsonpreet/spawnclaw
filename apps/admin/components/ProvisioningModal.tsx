'use client';

import { useState, useEffect, useRef } from 'react';
import { adminApi } from '@/lib/admin-api';

interface SshConfig {
  host: string;
  port?: number;
  username?: string;
  password?: string;
  privateKey?: string;
  repoUrl?: string;
  githubToken?: string;
}

interface ProvisioningModalProps {
  providerId: string;
  providerUrl?: string;
  initialSsh?: SshConfig;
  onClose: () => void;
}

interface StepInfo {
  name: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'failed';
  output: string;
}

interface ProvisioningJob {
  providerId: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt: string;
  currentStep: number;
  steps: StepInfo[];
  error: string | null;
}

export default function ProvisioningModal({ providerId, providerUrl, initialSsh, onClose }: ProvisioningModalProps) {
  const hasInitialSsh = !!initialSsh;
  const [phase, setPhase] = useState<'form' | 'progress'>(hasInitialSsh ? 'progress' : 'form');
  const [host, setHost] = useState(() => {
    if (initialSsh?.host) return initialSsh.host;
    if (!providerUrl) return '';
    try {
      const u = new URL(providerUrl);
      return u.hostname;
    } catch {
      return '';
    }
  });
  const [sshPort, setSshPort] = useState(String(initialSsh?.port || 22));
  const [username, setUsername] = useState(initialSsh?.username || 'root');
  const [authMethod, setAuthMethod] = useState<'password' | 'key'>(initialSsh?.privateKey ? 'key' : 'password');
  const [password, setPassword] = useState(initialSsh?.password || '');
  const [privateKey, setPrivateKey] = useState(initialSsh?.privateKey || '');
  const [repoUrl, setRepoUrl] = useState(initialSsh?.repoUrl || '');
  const [githubToken, setGithubToken] = useState(initialSsh?.githubToken || '');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [job, setJob] = useState<ProvisioningJob | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const autoStarted = useRef(false);

  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  // Auto-start provisioning if SSH creds were passed in
  useEffect(() => {
    if (hasInitialSsh && !autoStarted.current) {
      autoStarted.current = true;
      autoStartProvisioning();
    }
  }, []);

  const autoStartProvisioning = async () => {
    if (!initialSsh) return;
    try {
      const sshConfig: any = {
        host: initialSsh.host,
        port: initialSsh.port || 22,
        username: initialSsh.username || 'root',
      };
      if (initialSsh.password) sshConfig.password = initialSsh.password;
      if (initialSsh.privateKey) sshConfig.privateKey = initialSsh.privateKey;
      if (initialSsh.repoUrl) sshConfig.repoUrl = initialSsh.repoUrl;
      if (initialSsh.githubToken) sshConfig.githubToken = initialSsh.githubToken;

      await adminApi.provisionProvider(providerId, sshConfig);
      startStreaming();
    } catch (err) {
      setError((err as Error).message);
      setPhase('form');
    }
  };

  const startProvisioning = async () => {
    if (!host) {
      setError('Host/IP is required');
      return;
    }
    if (authMethod === 'password' && !password) {
      setError('Password is required');
      return;
    }
    if (authMethod === 'key' && !privateKey) {
      setError('SSH private key is required');
      return;
    }

    setStarting(true);
    setError('');

    try {
      const sshConfig: any = {
        host,
        port: parseInt(sshPort) || 22,
        username: username || 'root',
      };
      if (authMethod === 'password') {
        sshConfig.password = password;
      } else {
        sshConfig.privateKey = privateKey;
      }
      if (repoUrl) {
        sshConfig.repoUrl = repoUrl;
      }
      if (githubToken) {
        sshConfig.githubToken = githubToken;
      }

      await adminApi.provisionProvider(providerId, sshConfig);
      setPhase('progress');
      startStreaming();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const startStreaming = () => {
    const url = adminApi.getProvisioningStreamUrl(providerId);
    const token = (adminApi as any).token;
    // SSE doesn't support custom headers, so we poll instead
    const interval = setInterval(async () => {
      try {
        const status = await adminApi.getProvisioningStatus(providerId);
        setJob(status);
        if (status.status === 'completed' || status.status === 'failed' || status.status === 'cancelled') {
          clearInterval(interval);
        }
      } catch {
        // ignore polling errors
      }
    }, 1500);

    // Store interval for cleanup
    eventSourceRef.current = { close: () => clearInterval(interval) } as any;
  };

  const handleCancel = async () => {
    try {
      await adminApi.cancelProvisioning(providerId);
    } catch {
      // ignore
    }
  };

  const stepIcon = (status: string) => {
    switch (status) {
      case 'done':
        return (
          <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        );
      case 'running':
        return (
          <div className="w-4 h-4 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
        );
      case 'failed':
        return (
          <svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        );
      default:
        return <div className="w-4 h-4 rounded-full border border-[#3a3a4a]" />;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-[#12121a] border border-[#2a2a3a] rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {phase === 'form' ? (
          <div className="p-6">
            <h2 className="font-display font-semibold text-lg mb-1">Provision VPS</h2>
            <p className="text-xs text-gray-400 mb-4">
              SSH into <span className="text-white font-mono">{providerId}</span> and install Docker, spawn-agent, and everything needed.
            </p>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg p-3 mb-4">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="text-xs text-gray-400 block mb-1">Host / IP</label>
                  <input
                    type="text"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    placeholder="167.71.0.1"
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400 block mb-1">SSH Port</label>
                  <input
                    type="number"
                    value={sshPort}
                    onChange={(e) => setSshPort(e.target.value)}
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="root"
                  className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">Authentication</label>
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setAuthMethod('password')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      authMethod === 'password'
                        ? 'bg-red-600 text-white'
                        : 'bg-[#2a2a3a] text-gray-400 hover:text-white'
                    }`}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMethod('key')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      authMethod === 'key'
                        ? 'bg-red-600 text-white'
                        : 'bg-[#2a2a3a] text-gray-400 hover:text-white'
                    }`}
                  >
                    SSH Key
                  </button>
                </div>
                {authMethod === 'password' ? (
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="SSH password"
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                  />
                ) : (
                  <textarea
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    placeholder="-----BEGIN OPENSSH PRIVATE KEY-----&#10;..."
                    rows={4}
                    className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600 font-mono text-xs"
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
                  className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1">GitHub Token <span className="text-gray-500">(required for private repos)</span></label>
                <input
                  type="password"
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                  className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-600"
                />
                <p className="text-xs text-gray-500 mt-1">
                  GitHub → Settings → Developer Settings → Personal Access Tokens. Needs "Contents" read access.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm text-gray-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={startProvisioning}
                disabled={starting}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
              >
                {starting ? 'Starting...' : 'Start Provisioning'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display font-semibold text-lg">Provisioning VPS</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {host} &middot; {job?.status === 'completed' ? 'Complete' : job?.status === 'failed' ? 'Failed' : job?.status === 'cancelled' ? 'Cancelled' : 'In progress...'}
                </p>
              </div>
              {job?.status === 'completed' && (
                <div className="px-2.5 py-1 bg-emerald-500/10 text-emerald-400 text-xs font-medium rounded-md">
                  Success
                </div>
              )}
              {job?.status === 'failed' && (
                <div className="px-2.5 py-1 bg-red-500/10 text-red-400 text-xs font-medium rounded-md">
                  Failed
                </div>
              )}
            </div>

            {job?.error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg p-3 mb-4">
                {job.error}
              </div>
            )}

            <div className="space-y-1.5 mb-4">
              {job?.steps.map((step, i) => (
                <div
                  key={step.name}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                    step.status === 'running' ? 'bg-white/[0.03]' : ''
                  }`}
                >
                  <div className="flex-shrink-0">{stepIcon(step.status)}</div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm ${
                      step.status === 'done' ? 'text-gray-400' :
                      step.status === 'running' ? 'text-white' :
                      step.status === 'failed' ? 'text-red-400' :
                      'text-gray-500'
                    }`}>
                      {step.label}
                    </p>
                    {step.output && step.status !== 'pending' && (
                      <p className="text-xs text-gray-500 mt-0.5 truncate">{step.output}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-3 border-t border-[#2a2a3a] pt-4">
              {job?.status === 'running' && (
                <button
                  onClick={handleCancel}
                  className="px-4 py-2 text-sm text-red-400 hover:text-red-300 transition-colors"
                >
                  Cancel
                </button>
              )}
              {(job?.status === 'completed' || job?.status === 'failed' || job?.status === 'cancelled') && (
                <button
                  onClick={onClose}
                  className="px-4 py-2 bg-[#2a2a3a] hover:bg-[#3a3a4a] text-white rounded-lg text-sm font-medium transition-colors"
                >
                  Close
                </button>
              )}
              {job?.status === 'failed' && (
                <button
                  onClick={() => { setPhase('form'); setJob(null); setError(''); }}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  Retry
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
