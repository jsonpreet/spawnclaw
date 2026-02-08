-- SpawnClaw Platform Configuration: AI providers, channels, credits, coupons
-- Run: psql $DATABASE_URL < supabase/migrations/20250208000000_platform_config.sql

-- AI Provider configurations (admin-managed)
CREATE TABLE IF NOT EXISTS ai_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  api_key TEXT DEFAULT '',
  enabled INTEGER DEFAULT 0,
  models TEXT DEFAULT '[]',
  icon TEXT DEFAULT '',
  description TEXT DEFAULT '',
  config TEXT DEFAULT '{}',
  priority INTEGER DEFAULT 5,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Channel configurations (admin-managed)
CREATE TABLE IF NOT EXISTS channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled INTEGER DEFAULT 0,
  icon TEXT DEFAULT '',
  description TEXT DEFAULT '',
  config_schema TEXT DEFAULT '[]',
  global_config TEXT DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Credit packages (admin-defined pricing)
CREATE TABLE IF NOT EXISTS credit_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  price_usd NUMERIC NOT NULL,
  credits NUMERIC NOT NULL,
  description TEXT DEFAULT '',
  enabled INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Credit transaction ledger
CREATE TABLE IF NOT EXISTS credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  description TEXT DEFAULT '',
  reference_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_credit_tx_user ON credit_transactions(user_id);

-- Coupons
CREATE TABLE IF NOT EXISTS coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL,
  value NUMERIC NOT NULL,
  applies_to TEXT NOT NULL DEFAULT 'both',
  max_uses INTEGER,
  used_count INTEGER DEFAULT 0,
  min_purchase NUMERIC DEFAULT 0,
  valid_from TIMESTAMPTZ DEFAULT NOW(),
  valid_until TIMESTAMPTZ,
  enabled INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);

-- Coupon redemptions
CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES coupons(id),
  user_id UUID NOT NULL REFERENCES users(id),
  amount_saved NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_user ON coupon_redemptions(user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON coupon_redemptions(coupon_id);

-- Instance packages (admin-defined pricing tiers shown on frontend)
CREATE TABLE IF NOT EXISTS instance_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  badge TEXT DEFAULT '',
  price_usd NUMERIC NOT NULL,
  subtitle TEXT DEFAULT '',
  features TEXT DEFAULT '[]',
  button_text TEXT DEFAULT 'Spawn Instance',
  is_featured INTEGER DEFAULT 0,
  enabled INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add credits columns to users
ALTER TABLE users ADD COLUMN IF NOT EXISTS credits NUMERIC DEFAULT '0';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_free_credit_at TIMESTAMPTZ;
