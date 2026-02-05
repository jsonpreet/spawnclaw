# Supabase schema for SpawnClaw

Run migrations via Supabase:

1. **Supabase Dashboard:** Project Settings → SQL Editor → paste and run the SQL from `migrations/20250205000000_initial_schema.sql`.

2. **Supabase CLI:** From repo root, `supabase link` (if not already), then `supabase db push` to apply migrations.

Schema: `users`, `instances`, `instances_channels`, `payments`. See the migration file for columns and indexes.
