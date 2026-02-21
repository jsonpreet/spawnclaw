import { getAllSettings, upsertSetting } from './db.js';

const cache = new Map();

const DEFAULTS = {
  TREASURY_BASE: '',
  TREASURY_SOLANA: '',
  TOKEN_ADDRESS_BASE: '',
  TOKEN_ADDRESS_SOLANA: '',
  TOKEN_DECIMALS_BASE: '18',
  TOKEN_DECIMALS_SOLANA: '6',
  INSTANCE_COST_USD: '15',
  BASE_RPC_URL: 'https://mainnet.base.org',
  SOLANA_RPC_URL: 'https://api.mainnet-beta.solana.com',
  OPENROUTER_PROVISIONING_KEY: '',
  MONTHLY_KEY_LIMIT_USD: '5',
  USAGE_SYNC_INTERVAL_MS: '60000',
};

export async function loadSettings() {
  const rows = await getAllSettings();
  cache.clear();
  for (const row of rows) {
    cache.set(row.key, row.value);
  }
  for (const [key, value] of Object.entries(DEFAULTS)) {
    if (!cache.has(key)) {
      cache.set(key, value);
    }
  }
  console.log(`Settings loaded: ${cache.size} keys`);
}

export function get(key) {
  return cache.get(key) ?? DEFAULTS[key] ?? null;
}

export function getNumber(key) {
  return Number(get(key)) || 0;
}

export function getList(key) {
  const val = get(key) || '';
  return val.split(',').map(s => s.trim()).filter(Boolean);
}

export function getAll() {
  return Object.fromEntries(cache);
}

export async function set(key, value) {
  await upsertSetting(key, value);
  cache.set(key, value);
}

export async function setMultiple(entries) {
  for (const { key, value } of entries) {
    await upsertSetting(key, value);
    cache.set(key, value);
  }
}
