# SpawnClaw

A crypto-native platform that spawns AI agent instances in under 1 minute using Docker.

## Quick Start

```bash
# Build Docker runtime
cd docker-runtime && docker build -t spawnclaw-runtime .

# Run OpenClaw instance
docker run -d -p 18789:18789 \
  -e ANTHROPIC_API_KEY=sk-ant-xxx \
  -e TG_BOT_TOKEN=123:ABC \
  spawnclaw-runtime

# Start Spawn Agent API
cd spawn-agent && npm install && npm start
```

## Architecture

```
User (Browser)
    ↓
Frontend (Next.js)
    ↓ HTTPS
Control Plane API (Backend)
    ↓ HTTPS + Secret
Spawn Agent (Infra API)
    ↓
Docker Engine
    ↓
SpawnClaw Instance (Container)
```

## Components

### Docker Runtime (`docker-runtime/`)
- Auto-installs OpenClaw CLI on startup
- Configures AI providers (Anthropic, OpenAI, Gemini, etc.)
- Starts OpenClaw Gateway on port 18789
- Supports Telegram/WhatsApp channels

### Spawn Agent (`spawn-agent/`)
- REST API for Docker container management
- `/spawn` - Create new instances
- `/stop` - Stop instances
- `/status/:id` - Check instance status
- Bearer token authentication

## Documentation

- [Roadmap](spawnclaw.md) - Complete infrastructure plan
- [Phase 1 Summary](PHASE-1-COMPLETE.md) - Docker implementation details
- [Docker Runtime README](docker-runtime/README.md) - Image documentation
- [1-Click Deploy Guide](docker-runtime/1-CLICK-DEPLOY.md) - Deployment instructions
- [Spawn Agent API](spawn-agent/README.md) - API documentation

## Configuration

### Environment Variables

```bash
# AI Provider (choose one)
ANTHROPIC_API_KEY=sk-ant-xxx
OPENAI_API_KEY=sk-xxx
GEMINI_API_KEY=xxx
ZAI_API_KEY=xxx

# Gateway Settings
GATEWAY_PORT=18789
GATEWAY_BIND=0.0.0.0

# Channels
TG_BOT_TOKEN=123456789:ABC
WHATSAPP_PHONE=+15555550123

# Spawn Agent
SPAWNCLAW_SECRET=your-secret
PORT=4000
```

## Roadmap

- [x] Phase 1: Docker Runtime & Spawn Agent API
- [x] Phase 2: Control Plane Backend API
- [x] Phase 3: Frontend Dashboard
- [ ] Phase 4: Payments & Wallet Integration

## Phase Status

### Phase 1 ✅ Complete
- Docker runtime image with OpenClaw auto-install
- Spawn Agent API for container management
- Full documentation and deployment guides

### Phase 2 ✅ Complete
- Control Plane Backend API with SQLite database
- Instance CRUD operations
- Spawn Agent integration
- User validation and authorization

### Phase 3 ✅ Complete
- Next.js frontend with TypeScript
- Wallet authentication (MetaMask)
- Dashboard with instance list
- Instance creation wizard
- Real-time status updates
- Responsive design

## Resource Requirements

Per instance:
- Memory: 512 MB
- CPU: 1 core
- Port: 18789

## Security

- Bearer token authentication for Spawn Agent
- Firewall protection (allow only Control Plane IP)
- Gateway token authentication
- API keys stored in environment variables

## License

MIT
