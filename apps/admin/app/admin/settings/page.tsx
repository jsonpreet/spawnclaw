'use client';

import { useState, useEffect } from 'react';
import { adminApi } from '@/lib/admin-api';

interface SettingGroup {
  label: string;
  description: string;
  fields: { key: string; label: string; placeholder: string; type?: string }[];
}

const groups: SettingGroup[] = [
  {
    label: 'Treasury Wallets',
    description: 'Wallet addresses that receive $SPAWNCLAW deposits. Comma-separated for multiple.',
    fields: [
      { key: 'TREASURY_BASE', label: 'Base Treasury', placeholder: '0xAddr1,0xAddr2' },
      { key: 'TREASURY_SOLANA', label: 'Solana Treasury', placeholder: 'SolAddr1,SolAddr2' },
    ],
  },
  {
    label: 'Token Configuration',
    description: 'Contract addresses and decimal settings for $SPAWNCLAW token.',
    fields: [
      { key: 'TOKEN_ADDRESS_BASE', label: 'Token Address (Base)', placeholder: '0x...' },
      { key: 'TOKEN_ADDRESS_SOLANA', label: 'Token Address (Solana)', placeholder: 'SPL mint address' },
      { key: 'TOKEN_DECIMALS_BASE', label: 'Token Decimals (Base)', placeholder: '18', type: 'number' },
      { key: 'TOKEN_DECIMALS_SOLANA', label: 'Token Decimals (Solana)', placeholder: '6', type: 'number' },
    ],
  },
  {
    label: 'Pricing',
    description: 'Cost per instance in USD.',
    fields: [
      { key: 'INSTANCE_COST_USD', label: 'Instance Cost (USD)', placeholder: '15', type: 'number' },
    ],
  },
  {
    label: 'RPC Endpoints',
    description: 'Blockchain RPC endpoints for deposit verification.',
    fields: [
      { key: 'BASE_RPC_URL', label: 'Base RPC URL', placeholder: 'https://mainnet.base.org' },
      { key: 'SOLANA_RPC_URL', label: 'Solana RPC URL', placeholder: 'https://api.mainnet-beta.solana.com' },
    ],
  },
];

export default function SettingsPage() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await adminApi.getSettings();
      setValues(data);
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const saveAll = async () => {
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const entries = groups.flatMap((g) =>
        g.fields.map((f) => ({ key: f.key, value: values[f.key] || '' }))
      );
      await adminApi.updateSettings(entries);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-highlight border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-bold text-2xl text-dark">Settings</h1>
          <p className="text-muted text-sm mt-1">Configure treasury, tokens, pricing, and RPC endpoints.</p>
        </div>
        <button
          onClick={saveAll}
          disabled={saving}
          className="px-4 py-2 bg-highlight hover:bg-highlight-hover text-white rounded-full text-sm font-bold transition-colors disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save All'}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg p-3 mb-4">
          {error}
        </div>
      )}

      {saved && (
        <div className="bg-brand-green/10 border border-brand-green/20 text-brand-green text-sm rounded-lg p-3 mb-4">
          Settings saved successfully.
        </div>
      )}

      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.label} className="bg-white border border-border rounded-2xl p-6 shadow-sm">
            <h2 className="font-display font-bold text-base text-dark mb-1">{group.label}</h2>
            <p className="text-xs text-muted mb-4">{group.description}</p>
            <div className="space-y-3">
              {group.fields.map((field) => (
                <div key={field.key}>
                  <label className="text-xs text-muted block mb-1">{field.label}</label>
                  <input
                    type={field.type || 'text'}
                    value={values[field.key] || ''}
                    onChange={(e) => handleChange(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full bg-white border border-border rounded-xl px-4 py-3 text-sm text-dark placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-highlight focus:border-highlight"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
