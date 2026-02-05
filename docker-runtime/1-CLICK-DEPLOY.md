# 1-Click Deploy OpenClaw System

This guide explains how to deploy OpenClaw instances in under 1 minute using SpawnClaw.

## Overview

SpawnClaw provides 1-click deployment of OpenClaw instances by:
1. Installing OpenClaw CLI automatically in Docker
2. Running non-interactive configuration wizard
3. Starting the OpenClaw Gateway with your settings

## How It Works

### On Container Start

When a SpawnClaw container starts, it automatically:

1. **Installs OpenClaw CLI** - Downloads and installs the latest OpenClaw CLI
2. **Runs Setup Wizard** - Configures OpenClaw with environment variables (non-interactive)
3. **Configures Channels** - Sets up Telegram/WhatsApp tokens if provided
4. **Starts Gateway** - Launches the OpenClaw Gateway on the specified port

All of this happens automatically - no manual intervention needed!

## Configuration Options

### AI Provider Keys (Choose one)

Set one of these environment variables to configure the AI model:

```bash
# Anthropic (recommended)
ANTHROPIC_API_KEY=sk-ant-xxx

# OpenAI
OPENAI_API_KEY=sk-xxx

# Google Gemini
GEMINI_API_KEY=xxx

# OpenCode Zen
ZAI_API_KEY=xxx

# Vercel AI Gateway
AI_GATEWAY_API_KEY=xxx
```

### Gateway Settings

```bash
# Gateway port (default: 18789)
GATEWAY_PORT=18789

# Gateway bind address (default: 0.0.0.0)
GATEWAY_BIND=0.0.0.0
```

### Channel Configuration

```bash
# Telegram Bot Token
TG_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrSTUvwxYZ

# WhatsApp Phone Number (for allowlist)
WHATSAPP_PHONE=+15555550123
```

### Daemon Settings

```bash
# Install background daemon (default: false)
INSTALL_DAEMON=false
```

## Quick Start Example

### 1. Build the Docker Image

```bash
cd docker-runtime
docker build -t spawnclaw-runtime .
```

### 2. Run with Minimal Config (Anthropic)

```bash
docker run -d \
  --name my-openclaw \
  --memory=512m --cpus=1 \
  -p 18789:18789 \
  -e ANTHROPIC_API_KEY=sk-ant-xxx \
  -e TG_BOT_TOKEN=123456:ABC \
  spawnclaw-runtime
```

### 3. Verify Gateway is Running

```bash
curl http://localhost:18789/health
```

### 4. Test via Telegram

Send a message to your Telegram bot. The instance will automatically be configured and ready to respond!

## API Deployment

Use the Spawn Agent API to deploy instances programmatically:

```bash
curl -X POST http://spawn-agent:4000/spawn \
  -H "Authorization: Bearer YOUR_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "instanceId": "user-123-instance",
    "tgToken": "123456789:ABC",
    "anthropicApiKey": "sk-ant-xxx",
    "memory": "512m",
    "cpus": "1",
    "gatewayPort": "18789"
  }'
```

**Response:**
```json
{
  "status": "running",
  "instanceId": "user-123-instance",
  "containerId": "abc123def456",
  "gatewayPort": "18789",
  "gatewayEndpoint": "ws://0.0.0.0:18789"
}
```

## What Gets Configured Automatically

### Model/Auth
- AI provider credentials
- Default model selection

### Gateway
- Port and bind settings
- Token-based authentication (auto-generated)
- WebSocket endpoint

### Channels
- Telegram bot token (if provided)
- WhatsApp allowlist (if phone number provided)

### Workspace
- Default workspace location: `~/.openclaw/workspace`
- Bootstrap files automatically created

### Daemon (optional)
- Background service (Linux systemd or macOS LaunchAgent)

## Resource Limits

For the Starter $10 Package:

```bash
# Memory limit
--memory=512m

# CPU limit
--cpus=1
```

## Troubleshooting

### Container Not Starting

Check logs:
```bash
docker logs my-openclaw
```

### Gateway Not Responding

Verify port binding:
```bash
docker ps
```

Check if gateway is running:
```bash
docker exec my-openclaw openclaw gateway status
```

### AI Model Not Working

Check configuration:
```bash
docker exec my-openclaw cat ~/.openclaw/openclaw.json
```

### Telegram Bot Not Responding

Verify token is correct:
```bash
docker exec my-openclaw cat ~/.openclaw/credentials/telegram/bot-token
```

## Next Steps

After deployment, you can:

1. **Chat via Control UI** - Open `http://localhost:18789/` in browser
2. **Connect via API** - Use the WebSocket endpoint
3. **Add Skills** - Install OpenClaw skills
4. **Monitor** - Check health and status

## Architecture

```
Docker Container (SpawnClaw Runtime)
├── OpenClaw CLI (installed automatically)
├── Configuration (non-interactive wizard)
├── Gateway (running on port 18789)
├── Channels (Telegram/WhatsApp)
└── Workspace (~/.openclaw/workspace)
```

## Security Notes

- Store API keys securely (use secrets management in production)
- Use firewall rules to restrict gateway access
- Keep gateway auth token enabled (default)
- Limit container resources appropriately

## See Also

- [Spawn Agent API](../spawn-agent/README.md)
- [OpenClaw Documentation](https://docs.openclaw.ai)
- [Docker Setup](./README.md)
