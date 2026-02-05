'use client';

import { useState, useEffect, FormEvent } from 'react';
import { useWallet } from '@/components/WalletProvider';
import { apiClient } from '@/lib/api';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type Step = 1 | 2 | 3 | 4;

export default function CreateInstanceWizard() {
  const router = useRouter();
  const { address, isConnected } = useWallet();
  const [step, setStep] = useState<Step>(1);
  const [packages, setPackages] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isConnected && address) {
      apiClient.setToken(address);
      apiClient.getBalance().then((d) => setPackages(d.packages)).catch(() => setPackages(0));
    }
  }, [isConnected, address]);

  const [formData, setFormData] = useState({
    activator: 'general',
    channel: 'telegram',
    aiProvider: 'anthropic',
    telegramBotToken: '',
    phoneNumber: '',
    selectedModels: [] as string[],
  });

  const handleInputChange = (e: FormEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target as HTMLInputElement;
    setFormData(prev => ({ ...prev, [name]: value }));
    setError('');
  };

  const validateStep = (currentStep: Step): boolean => {
    switch (currentStep) {
      case 1:
        return true;
      case 2:
        if (!formData.aiProvider) {
          setError('Please select an AI provider');
          return false;
        }
        return true;
      case 3:
        if (formData.channel === 'telegram' && !formData.telegramBotToken) {
          setError('Please enter your Telegram bot token');
          return false;
        }
        if (formData.channel === 'whatsapp' && !formData.phoneNumber) {
          setError('Please enter your WhatsApp phone number');
          return false;
        }
        return true;
      case 4:
        return true;
      default:
        return false;
    }
  };

  const nextStep = () => {
    if (validateStep(step)) {
      setStep((prev) => prev + 1 as Step);
    }
  };

  const prevStep = () => {
    if (step > 1) {
      setStep((prev) => prev - 1 as Step);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateStep(step)) return;

    setLoading(true);
    setError('');

    try {
      apiClient.setToken(address!);

      const channelConfig: any = {};
      if (formData.channel === 'telegram') {
        channelConfig.telegramBotToken = formData.telegramBotToken;
      } else if (formData.channel === 'whatsapp') {
        channelConfig.phoneNumber = formData.phoneNumber;
      }

      await apiClient.createInstance({
        activator: formData.activator,
        channel: formData.channel,
        channelConfig,
        selectedModels: formData.selectedModels,
      });

      router.push('/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="max-w-2xl mx-auto py-24 px-4">
        <div className="card text-center py-12">
          <h2 className="heading-display text-xl mb-3 text-dark">Connect Your Wallet</h2>
          <p className="text-muted mb-6">
            Please connect your crypto wallet to create an instance
          </p>
          <Link href="/" className="btn-primary">
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  const hasPackage = packages !== null && packages >= 1;

  return (
    <div className="max-w-4xl mx-auto py-10 px-4">
      {packages !== null && !hasPackage && (
        <div className="card border-amber-500/30 bg-amber-500/10 mb-6">
          <h2 className="font-display font-semibold text-lg text-amber-400 mb-2">Deposit tokens first</h2>
          <p className="text-muted text-sm mb-4">
            You need at least 1 package to create an instance. Deposit tokens on the Deposit page, then return here.
          </p>
          <Link href="/dashboard/deposit" className="btn-primary">
            Go to Deposit
          </Link>
        </div>
      )}
      <div className="card">
        <div className="mb-8">
          <h1 className="heading-display text-2xl mb-4 text-dark">Create New Instance</h1>
          <div className="flex items-center gap-3">
            <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-accent transition-all duration-300 rounded-full"
                style={{ width: `${(step / 4) * 100}%` }}
              />
            </div>
            <span className="text-sm text-muted font-medium">Step {step} of 4</span>
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        <div className="min-h-96">
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg mb-3 text-dark">Choose Activator</h2>
                <p className="text-muted mb-4 text-sm">
                  Select the type of AI agent you want to deploy
                </p>
                <div className="space-y-4">
                  <label className={`card cursor-pointer ${formData.activator === 'general' ? 'border-primary' : 'border-transparent'}`}>
                    <input
                      type="radio"
                      name="activator"
                      value="general"
                      checked={formData.activator === 'general'}
                      onChange={handleInputChange}
                      className="hidden"
                    />
                    <div>
                      <h3 className="text-xl font-bold mb-2">🤖 General Purpose</h3>
                      <p className="text-muted">
                        A versatile AI agent that can handle various tasks and queries
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg mb-3 text-dark">Select AI Provider</h2>
                <p className="text-muted mb-4">
                  Choose the AI model provider for your instance
                </p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {[
                    { value: 'anthropic', name: 'Anthropic', icon: '🤖', recommended: true },
                    { value: 'openai', name: 'OpenAI', icon: '🧠' },
                    { value: 'gemini', name: 'Google Gemini', icon: '🔮' },
                    { value: 'zai', name: 'Z.ai', icon: '⚡' },
                    { value: 'vercel', name: 'Vercel AI Gateway', icon: '🌐' },
                  ].map((provider) => (
                    <label
                      key={provider.value}
                      className={`card cursor-pointer ${formData.aiProvider === provider.value ? 'border-primary' : 'border-transparent'}`}
                    >
                      <input
                        type="radio"
                        name="aiProvider"
                        value={provider.value}
                        checked={formData.aiProvider === provider.value}
                        onChange={handleInputChange}
                        className="hidden"
                      />
                      <div className="text-center">
                        <div className="text-4xl mb-2">{provider.icon}</div>
                        <div className="font-semibold mb-1">{provider.name}</div>
                        {provider.recommended && (
                          <span className="text-xs bg-accent/20 text-accent px-2 py-1 rounded">
                            Recommended
                          </span>
                        )}
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg mb-3 text-dark">Choose Channel</h2>
                <p className="text-muted mb-4">
                  Select how you want to communicate with your AI agent
                </p>
                <div className="space-y-4">
                  <label className={`card cursor-pointer ${formData.channel === 'telegram' ? 'border-primary' : 'border-transparent'}`}>
                    <input
                      type="radio"
                      name="channel"
                      value="telegram"
                      checked={formData.channel === 'telegram'}
                      onChange={handleInputChange}
                      className="hidden"
                    />
                    <div>
                      <h3 className="text-xl font-bold mb-2">📱 Telegram</h3>
                      <p className="text-muted mb-4">
                        Connect your agent via Telegram bot
                      </p>
                    </div>
                  </label>
                </div>

                {formData.channel === 'telegram' && (
                  <div className="card">
                    <label className="block mb-2 text-sm font-semibold">
                      Telegram Bot Token
                    </label>
                    <input
                      type="text"
                      name="telegramBotToken"
                      value={formData.telegramBotToken}
                      onChange={handleInputChange}
                      placeholder="123456789:ABCdefGHIjklMNOpqrSTUvwxYZ"
                      className="input w-full"
                    />
                    <p className="text-sm text-muted mt-2">
                      Get your bot token from <a href="https://t.me/botfather" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">@BotFather</a>
                    </p>
                  </div>
                )}

                <label className={`card cursor-pointer ${formData.channel === 'whatsapp' ? 'border-primary' : 'border-transparent'}`}>
                  <input
                    type="radio"
                    name="channel"
                    value="whatsapp"
                    checked={formData.channel === 'whatsapp'}
                    onChange={handleInputChange}
                    className="hidden"
                  />
                  <div>
                    <h3 className="text-xl font-bold mb-2">💬 WhatsApp</h3>
                    <p className="text-muted mb-4">
                      Connect your agent via WhatsApp
                    </p>
                  </div>
                </label>

                {formData.channel === 'whatsapp' && (
                  <div className="card">
                    <label className="block mb-2 text-sm font-semibold">
                      Your WhatsApp Phone Number
                    </label>
                    <input
                      type="text"
                      name="phoneNumber"
                      value={formData.phoneNumber}
                      onChange={handleInputChange}
                      placeholder="+15555550123"
                      className="input w-full"
                    />
                    <p className="text-sm text-muted mt-2">
                      Enter your phone number for the allowlist
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg mb-3 text-dark">Confirm & Deploy</h2>
                <p className="text-muted mb-6">
                  Review your configuration before deploying
                </p>
              </div>

              <div className="space-y-4">
                <div className="card">
                  <h3 className="font-semibold mb-2">Configuration Summary</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted">Activator:</span>
                      <span className="capitalize">{formData.activator}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">AI Provider:</span>
                      <span className="capitalize">{formData.aiProvider}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Channel:</span>
                      <span className="capitalize">{formData.channel}</span>
                    </div>
                    {formData.channel === 'telegram' && (
                      <div className="flex justify-between">
                        <span className="text-muted">Telegram Bot:</span>
                        <span className="font-mono text-sm">{formData.telegramBotToken.slice(0, 8)}***</span>
                      </div>
                    )}
                    {formData.channel === 'whatsapp' && (
                      <div className="flex justify-between">
                        <span className="text-muted">WhatsApp:</span>
                        <span>{formData.phoneNumber}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="card">
                  <h3 className="font-semibold mb-2">Resource Limits</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted">Memory:</span>
                      <span>512 MB</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">CPU:</span>
                      <span>1 Core</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Gateway Port:</span>
                      <span>18789</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-yellow-900/30 border border-yellow-700 rounded-lg p-4">
                <p className="text-sm">
                  <span className="font-bold">Note:</span> This will deploy a new AI agent instance
                  with the Starter package ($10/month). Your instance will be created in under 1 minute.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-between mt-8 pt-6 border-t border-gray-800">
          {step > 1 && (
            <button onClick={prevStep} className="btn-secondary" disabled={loading}>
              Previous
            </button>
          ) : (
            <Link href="/dashboard" className="btn-secondary">
              Cancel
            </Link>
          )}

          {step < 4 ? (
            <button onClick={nextStep} className="btn-primary" disabled={loading}>
              Next
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={loading || !hasPackage}
              className="btn-primary min-w-32"
            >
              {loading ? 'Deploying...' : !hasPackage ? 'Deposit tokens first' : 'Deploy Instance'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
