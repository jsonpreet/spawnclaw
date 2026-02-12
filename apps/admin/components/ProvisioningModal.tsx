'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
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
  const router = useRouter();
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
  const [repoUrl, setRepoUrl] = useState(initialSsh?.repoUrl || 'https://github.com/jsonpreet/spawnclaw.git');
  const [githubToken, setGithubToken] = useState(initialSsh?.githubToken || '');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showGithubToken, setShowGithubToken] = useState(false);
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
      // Navigate to server details page to see full progress and logs
      router.push(`/admin/providers/${providerId}`);
      onClose();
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
      // Navigate to server details page to see full progress and logs
      router.push(`/admin/providers/${providerId}`);
      onClose();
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
          <svg className="w-4 h-4 text-brand-green" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        );
      case 'running':
        return (
          <div className="w-4 h-4 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
        );
      case 'failed':
        return (
          <svg className="w-4 h-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        );
      default:
        return <div className="w-4 h-4 rounded-full border border-border" />;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white border border-border rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {phase === 'form' ? (
          <div className="p-6">
            <h2 className="font-display font-semibold text-lg text-dark mb-1">Provision VPS</h2>
            <p className="text-xs text-muted mb-4">
              SSH into <span className="text-dark font-mono">{providerId}</span> and install Docker, spawn-agent, and everything needed.
            </p>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg p-3 mb-4">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="text-xs text-muted block mb-1">Host / IP</label>
                  <input
                    type="text"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    placeholder="167.71.0.1"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted block mb-1">SSH Port</label>
                  <input
                    type="number"
                    value={sshPort}
                    onChange={(e) => setSshPort(e.target.value)}
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="root"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                />
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">Authentication</label>
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setAuthMethod('password')}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      authMethod === 'password'
                        ? 'bg-highlight text-white'
                        : 'bg-light-gray text-muted hover:text-dark'
                    }`}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMethod('key')}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                      authMethod === 'key'
                        ? 'bg-highlight text-white'
                        : 'bg-light-gray text-muted hover:text-dark'
                    }`}
                  >
                    SSH Key
                  </button>
                </div>
                {authMethod === 'password' ? (
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="SSH password"
                      className="w-full bg-white border border-border rounded-xl px-4 py-3 pr-10 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-dark transition-colors"
                    >
                      {showPassword ? (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      )}
                    </button>
                  </div>
                ) : (
                  <textarea
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    placeholder="-----BEGIN OPENSSH PRIVATE KEY-----&#10;..."
                    rows={4}
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-xs text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300 font-mono"
                  />
                )}
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">Git Repo URL</label>
                <input
                  type="text"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/jsonpreet/spawnclaw.git"
                  className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                />
              </div>

              <div>
                <label className="text-xs text-muted block mb-1">GitHub Token <span className="text-muted">(required for private repos)</span></label>
                <div className="relative">
                  <input
                    type={showGithubToken ? 'text' : 'password'}
                    value={githubToken}
                    onChange={(e) => setGithubToken(e.target.value)}
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 pr-10 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight transition-all duration-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGithubToken(!showGithubToken)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-dark transition-colors"
                  >
                    {showGithubToken ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    )}
                  </button>
                </div>
                <p className="text-xs text-muted mt-1">
                  GitHub → Settings → Developer Settings → Personal Access Tokens. Needs "Contents" read access.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm text-muted hover:text-dark transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={startProvisioning}
                disabled={starting}
                className="px-4 py-2 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors disabled:opacity-50"
              >
                {starting ? 'Starting...' : 'Start Provisioning'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6">
            {/* Header */}
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display font-semibold text-lg text-dark">Provisioning VPS</h2>
              {job?.status === 'completed' && (
                <div className="px-2.5 py-1 bg-brand-green/10 text-brand-green text-xs font-medium rounded-md">
                  Complete
                </div>
              )}
              {job?.status === 'failed' && (
                <div className="px-2.5 py-1 bg-red-50 text-red-500 text-xs font-medium rounded-md">
                  Failed
                </div>
              )}
              {job?.status === 'running' && (
                <div className="px-2.5 py-1 bg-amber-50 text-amber-600 text-xs font-medium rounded-md">
                  In Progress
                </div>
              )}
            </div>
            <p className="text-xs text-muted mb-4">{host}</p>

            {/* Progress bar */}
            {job?.steps && (() => {
              // Exclude "done" step from progress calculation
              const workingSteps = job.steps.slice(0, -1);
              const completedSteps = workingSteps.filter(s => s.status === 'done').length;
              const totalSteps = workingSteps.length;
              const progress = Math.round((completedSteps / totalSteps) * 100);
              return (
                <div className="mb-4">
                  <div className="flex justify-between text-xs text-muted mb-1.5">
                    <span>
                      Step {completedSteps} of {totalSteps}
                    </span>
                    <span>
                      {progress}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-border rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        job.status === 'failed' ? 'bg-red-500' :
                        job.status === 'completed' ? 'bg-brand-green' :
                        'bg-highlight'
                      }`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              );
            })()}

            {/* Error banner */}
            {job?.error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg p-3 mb-4">
                {job.error}
              </div>
            )}

            {/* Steps list */}
            <div className="space-y-0.5 mb-4">
              {job?.steps.map((step, i) => (
                <div
                  key={step.name}
                  className={`flex items-start gap-3 px-3 py-2 rounded-lg transition-colors ${
                    step.status === 'running' ? 'bg-light-gray border border-border' : ''
                  }`}
                >
                  <div className="flex-shrink-0 mt-0.5">
                    {stepIcon(step.status)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted font-mono w-4">{i + 1}</span>
                      <p className={`text-sm ${
                        step.status === 'done' ? 'text-muted' :
                        step.status === 'running' ? 'text-dark font-medium' :
                        step.status === 'failed' ? 'text-red-500' :
                        'text-gray-400'
                      }`}>
                        {step.label}
                      </p>
                    </div>
                    {step.output && (step.status === 'done' || step.status === 'running' || step.status === 'failed') && (
                      <p className={`text-xs mt-0.5 ml-6 truncate ${
                        step.status === 'failed' ? 'text-red-400' : 'text-muted'
                      }`}>
                        {step.output}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Log output area */}
            {job && (() => {
              const activeStep = job.steps.find(s => s.status === 'running') || job.steps.filter(s => s.status === 'done').pop() || job.steps.find(s => s.status === 'failed');
              return activeStep?.output ? (
                <div className="bg-light-gray border border-border rounded-xl p-3 mb-4">
                  <p className="text-xs text-muted mb-1 font-medium uppercase tracking-wider">Log</p>
                  <p className="text-xs text-muted font-mono break-all whitespace-pre-wrap leading-relaxed">
                    {activeStep.output}
                  </p>
                </div>
              ) : null;
            })()}

            {/* Success message */}
            {job?.status === 'completed' && (
              <div className="bg-brand-green/10 border border-brand-green/20 rounded-lg p-4 mb-4">
                <p className="text-brand-green text-sm font-medium">VPS provisioned successfully</p>
                <p className="text-brand-green/60 text-xs mt-1">
                  Docker installed, spawn-agent running on {host}:4000. Ready to create instances.
                </p>
              </div>
            )}

            {/* Action buttons */}
            <div className="flex justify-end gap-3 border-t border-border pt-4">
              {job?.status === 'running' && (
                <button
                  onClick={handleCancel}
                  className="px-4 py-2 text-sm text-red-500 hover:text-red-600 transition-colors"
                >
                  Cancel
                </button>
              )}
              {(job?.status === 'completed' || job?.status === 'failed' || job?.status === 'cancelled') && (
                <button
                  onClick={onClose}
                  className="px-4 py-2 bg-light-gray hover:bg-border text-dark rounded-lg text-sm font-medium transition-colors"
                >
                  Close
                </button>
              )}
              {job?.status === 'failed' && (
                <button
                  onClick={() => { setPhase('form'); setJob(null); setError(''); }}
                  className="px-4 py-2 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors"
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
