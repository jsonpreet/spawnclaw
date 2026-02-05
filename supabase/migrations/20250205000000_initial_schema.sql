-- SpawnClaw initial schema: users, instances, instances_channels, payments
-- Run via Supabase CLI: supabase db push
-- Or execute in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  package_type TEXT DEFAULT 'starter',
  has_paid INTEGER DEFAULT 0,
  api_key TEXT,
  blocked_at TIMESTAMPTZ,
  blocked_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_users_wallet ON users(wallet_address);

CREATE TABLE IF NOT EXISTS instances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  activator TEXT DEFAULT 'general',
  channel TEXT NOT NULL,
  channel_config TEXT,
  selected_models TEXT DEFAULT '[]',
  gateway_endpoint TEXT,
  container_id TEXT,
  status TEXT DEFAULT 'pending',
  memory TEXT DEFAULT '512m',
  cpus TEXT DEFAULT '1',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_instances_user ON instances(user_id);
CREATE INDEX IF NOT EXISTS idx_instances_status ON instances(status);

CREATE TABLE IF NOT EXISTS instances_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_id UUID NOT NULL REFERENCES instances(id) ON DELETE CASCADE,
  channel_type TEXT NOT NULL,
  token TEXT,
  allowlist TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  amount NUMERIC NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,
  external_id TEXT,
  package_type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_external ON payments(external_id);
