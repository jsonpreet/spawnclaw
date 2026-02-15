# SpawnClaw Project Memory

## Overview

SpawnClaw is a platform for deploying AI agent instances via Docker containers. It consists of:

- **API** (port 6702): Control plane for managing instances, users, payments
- **Web** (Next.js): Frontend dashboard
- **Spawn Agent** (port 4000): Manages Docker containers on the server

## Architecture

- Users create AI agent instances via the web dashboard
- API spawns Docker containers via Spawn Agent
- Each instance gets a unique OpenRouter API key (provisioned)
- WebSocket connection for real-time chat between user and AI agent

## Components

### apps/api/

- `index.js`: Main Express server with all API routes
- `providers/docker.js`: Docker provider for spawning containers
- `providers/compute-pool.js`: Manages compute providers
- `usage-sync.js`: Background job syncing OpenRouter usage
- `openrouter-keys.js`: OpenRouter API key management
- `db.js`: Database operations with Drizzle ORM
- `schema.js`: Database schema definitions

### spawn-agent/

- `index.js`: Express server managing Docker containers
- Runs on port 4000
- Uses SPAWNCLAW_SECRET for authentication

### apps/web/

- Next.js 16 application
- Dashboard pages: instances, chat, analytics, settings

## Key Endpoints

- `GET /api/analytics/summary`: Get analytics for all instances
- `GET /ws/chat/:instanceId`: WebSocket for chat

## Environment Variables

- `SPAWN_AGENT_URL`: URL of spawn-agent (e.g., http://localhost:4000)
- `SPAWN_AGENT_SECRET`: Secret for spawn-agent auth
- `OPENROUTER_PROVISIONING_KEY`: Key for managing sub-keys
- `DATABASE_URL`: PostgreSQL connection string

## Known Issues Fixed

1. Analytics not showing instances (container label/regex fix)
2. Duplicate React keys in chat (system-disconnect)
3. OpenRouter provisioning key truncation
4. Docker provider not initialized in API
5. Instance names not showing in analytics

## Database

- Uses Supabase PostgreSQL
- Key tables: users, instances, providers, openrouter_keys, settings
