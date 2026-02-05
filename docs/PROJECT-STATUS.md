# SpawnClaw - Complete Project Status

## 📊 Overview

SpawnClaw is a crypto-native platform that spawns AI agent instances in under 1 minute using Docker.

**Progress: Phase 2 Complete (2/4 phases done)**

---

## ✅ Phase 1: Docker Runtime & Spawn Agent API

### Components

**Docker Runtime** (`docker-runtime/`)
- ✅ Dockerfile (Debian + Node 22)
- ✅ Auto-install OpenClaw CLI via npm
- ✅ Setup script with git HTTPS configuration
- ✅ Entrypoint script for auto-configuration
- ✅ Support for multiple AI providers
- ✅ Telegram/WhatsApp channel support
- ✅ Complete documentation

**Spawn Agent API** (`spawn-agent/`)
- ✅ Express server (port 4000)
- ✅ Bearer token authentication
- ✅ Docker container management
- ✅ Endpoints: /spawn, /stop, /status/:id, /health
- ✅ Complete API documentation

### Quick Start

```bash
# Build Docker image
cd docker-runtime && docker build -t spawnclaw-runtime .

# Run OpenClaw instance
docker run -d -p 18789:18789 \
  -e ANTHROPIC_API_KEY=sk-ant-xxx \
  spawnclaw-runtime

# Start Spawn Agent
cd spawn-agent && npm install && npm start
```

---

## ✅ Phase 2: Control Plane Backend API

### Components

**Control Plane** (`control-plane/`)
- ✅ Express server (port 3000)
- ✅ SQLite database with 3 tables
- ✅ User management (wallet-based foundation)
- ✅ Instance CRUD operations
- ✅ Spawn Agent integration
- ✅ Status polling
- ✅ Complete API documentation

**Database Schema**
- `users` - Accounts with wallet addresses
- `instances` - Instance metadata and configuration
- `instances_channels` - Channel configurations

### API Endpoints

- `POST /api/instances/create` - Create new instance
- `GET /api/instances` - List user's instances
- `GET /api/instances/:id` - Get instance details
- `POST /api/instances/:id/stop` - Stop instance
- `POST /api/instances/:id/status` - Check status
- `GET /health` - Health check

### Quick Start

```bash
cd control-plane
npm install
npm run init-db
npm start
```

---

## 📋 Phase 3: Frontend Dashboard (Next)

### Planned Features

- [ ] Next.js frontend
- [ ] Wallet authentication
- [ ] Instance creation wizard
- [ ] Dashboard UI
- [ ] Real-time status updates
- [ ] Stop instance functionality

### Pages

- Landing page
- Dashboard (instances list)
- Instance creation wizard
- Instance details page

---

## 📋 Phase 4: Payments & Wallet Integration (Next)

### Planned Features

- [ ] Wallet-based authentication
- [ ] Payment verification ($10 package)
- [ ] Usage tracking
- [ ] Billing system
- [ ] Rate limiting
- [ ] User registration flow

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────┐
│              User (Browser)                        │
└────────────────────┬────────────────────────────────┘
                     │
                     ↓ HTTPS
┌─────────────────────────────────────────────────────┐
│         Control Plane (VPS A)                     │
│  ┌─────────────────────────────────────────┐      │
│  │  Next.js Frontend (Phase 3)         │      │
│  └──────────────┬──────────────────────────┘      │
│                 ↓                                  │
│  ┌─────────────────────────────────────────┐      │
│  │  Control Plane API (Phase 2)         │      │
│  │  - Express Server                    │      │
│  │  - SQLite Database                  │      │
│  │  - Instance Management              │      │
│  └──────────────┬──────────────────────────┘      │
└─────────────────┼─────────────────────────────────┘
                  │ HTTPS + Secret
                  ↓
┌─────────────────────────────────────────────────────┐
│         Compute Plane (VPS B)                     │
│  ┌─────────────────────────────────────────┐      │
│  │  Spawn Agent API (Phase 1)          │      │
│  │  - Express Server                    │      │
│  │  - Docker Control                   │      │
│  │  - Authentication                  │      │
│  └──────────────┬──────────────────────────┘      │
│                 ↓                                  │
│  ┌─────────────────────────────────────────┐      │
│  │  Docker Engine                     │      │
│  │  - Multiple Containers              │      │
│  │  - Resource Limits                 │      │
│  └──────────────┬──────────────────────────┘      │
└─────────────────┼─────────────────────────────────┘
                  │
                  ↓
┌─────────────────────────────────────────────────────┐
│     SpawnClaw Instances (Docker Containers)        │
│  ┌─────────────┐ ┌─────────────┐               │
│  │ Instance 1  │ │ Instance 2  │ ...           │
│  │ - OpenClaw  │ │ - OpenClaw  │               │
│  │ - Gateway   │ │ - Gateway   │               │
│  │ - Channels  │ │ - Channels  │               │
│  └─────────────┘ └─────────────┘               │
└─────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start (Full System)

### 1. Start Spawn Agent (Compute VPS)

```bash
cd spawn-agent
npm install
cp .env.example .env
# Edit .env with your secret
npm start
```

### 2. Start Control Plane (Control VPS)

```bash
cd control-plane
npm install
npm run init-db
cp .env.example .env
# Edit .env with Spawn Agent URL and secret
npm start
```

### 3. Create Instance via API

```bash
curl -X POST http://localhost:3000/api/instances/create \
  -H "Authorization: Bearer test-user-123" \
  -H "Content-Type: application/json" \
  -d '{
    "activator": "general",
    "channel": "telegram",
    "channelConfig": {
      "telegramBotToken": "123456789:ABC"
    }
  }'
```

### 4. Access Your Instance

- Gateway: `http://localhost:18789`
- Control UI: Gateway URL in browser
- Telegram: Message your bot

---

## 📦 Project Structure

```
spawnclaw/
├── README.md                    # Main project documentation
├── spawnclaw.md                 # Original roadmap
├── PHASE-1-COMPLETE.md         # Docker runtime details
├── PHASE-2-COMPLETE.md         # Control plane details
├── PROJECT-STATUS.md            # This file
│
├── docker-runtime/              # Phase 1: Docker Runtime
│   ├── Dockerfile              # OpenClaw runtime image
│   ├── setup.sh               # Auto-install script
│   ├── entrypoint.sh          # Configuration & startup
│   ├── .env.example           # Configuration template
│   ├── README.md              # Image documentation
│   └── 1-CLICK-DEPLOY.md     # Deployment guide
│
├── spawn-agent/                # Phase 1: Spawn Agent API
│   ├── index.js               # Express server
│   ├── package.json           # Dependencies
│   ├── .env.example           # Configuration
│   └── README.md              # API documentation
│
└── control-plane/              # Phase 2: Control Plane API
    ├── index.js               # Express server
    ├── init-db.js            # Database init
    ├── package.json           # Dependencies
    ├── .env.example           # Configuration
    └── README.md              # API documentation
```

---

## 🔧 Configuration

### Docker Runtime Environment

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
```

### Spawn Agent Environment

```bash
SPAWNCLAW_SECRET=your-secret-key
PORT=4000
```

### Control Plane Environment

```bash
PORT=3000
SPAWN_AGENT_URL=http://localhost:4000
SPAWN_AGENT_SECRET=your-spawn-agent-secret
NODE_ENV=development
```

---

## 📊 Resource Requirements

### Per Instance

- Memory: 512 MB
- CPU: 1 core
- Disk: ~500 MB initial + logs/data
- Port: 18789

### Spawn Agent

- Memory: 128 MB
- CPU: 0.1 core
- Port: 4000

### Control Plane

- Memory: 256 MB
- CPU: 0.5 core
- Port: 3000

---

## 🔒 Security

1. **Authentication**
   - Spawn Agent: Bearer token
   - Control Plane: Bearer token (temp), Phase 4: Wallet
   - Gateway: Auto-generated token

2. **Firewall Rules**
   - Control Plane: Allow only frontend IP
   - Spawn Agent: Allow only Control Plane IP
   - Gateway: Bind to specific IP when possible

3. **Secrets Management**
   - Use environment variables
   - Never commit secrets
   - Rotate regularly
   - Use secrets manager in production

---

## 🎯 Next Steps

### Immediate

1. Test full stack end-to-end
2. Create test users in database
3. Verify instance creation flow
4. Test status polling
5. Stop/start instances

### Phase 3: Frontend

1. Initialize Next.js project
2. Set up wallet authentication
3. Create instance wizard UI
4. Build dashboard
5. Add real-time updates

### Phase 4: Payments

1. Integrate wallet auth
2. Add payment verification
3. Track usage
4. Build billing system
5. Add rate limiting

---

## 📝 Documentation

- [Main README](README.md) - Project overview
- [Phase 1 Details](PHASE-1-COMPLETE.md) - Docker runtime
- [Phase 2 Details](PHASE-2-COMPLETE.md) - Control plane
- [Docker Runtime](docker-runtime/README.md) - Image docs
- [1-Click Deploy](docker-runtime/1-CLICK-DEPLOY.md) - Deployment guide
- [Spawn Agent API](spawn-agent/README.md) - API docs
- [Control Plane API](control-plane/README.md) - API docs
- [Original Roadmap](spawnclaw.md) - Infrastructure plan

---

## 📞 Support

For issues and questions:
- Check component-specific README files
- Review phase completion documents
- Refer to original roadmap

---

## 📜 License

MIT

---

**Last Updated:** February 5, 2026  
**Version:** 0.2.0  
**Status:** Phase 2 Complete (2/4)
