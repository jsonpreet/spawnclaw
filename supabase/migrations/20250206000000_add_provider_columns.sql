-- Migration: Add provider tracking columns to instances table
-- For multi-provider compute pool support

-- Add provider tracking columns
ALTER TABLE instances ADD COLUMN IF NOT EXISTS provider_id TEXT DEFAULT 'docker-default';
ALTER TABLE instances ADD COLUMN IF NOT EXISTS server_ip TEXT;
ALTER TABLE instances ADD COLUMN IF NOT EXISTS provider_instance_id TEXT;

-- Add index for provider queries
CREATE INDEX IF NOT EXISTS idx_instances_provider ON instances(provider_id);

-- Create compute_providers table for tracking registered providers
CREATE TABLE IF NOT EXISTS compute_providers (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  config JSONB,
  region TEXT DEFAULT 'default',
  priority INTEGER DEFAULT 0,
  enabled BOOLEAN DEFAULT true,
  max_instances INTEGER DEFAULT 100,
  cost_per_hour NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create provider_metrics table for scheduling decisions
CREATE TABLE IF NOT EXISTS provider_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id TEXT REFERENCES compute_providers(id) ON DELETE CASCADE,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  active_instances INTEGER DEFAULT 0,
  cpu_usage NUMERIC,
  memory_usage NUMERIC,
  avg_startup_time INTEGER,
  error_rate NUMERIC
);

-- Create index for metrics queries
CREATE INDEX IF NOT EXISTS idx_provider_metrics_provider ON provider_metrics(provider_id);
CREATE INDEX IF NOT EXISTS idx_provider_metrics_timestamp ON provider_metrics(timestamp);

-- Insert default docker provider
INSERT INTO compute_providers (id, type, name, region, priority, enabled)
VALUES ('docker-default', 'docker', 'Default Docker Provider', 'default', 5, true)
ON CONFLICT (id) DO NOTHING;
