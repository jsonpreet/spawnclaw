# Spawn Agent API

Infrastructure controller API for SpawnClaw. This service runs on the compute VPS and controls Docker containers.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file:
```bash
cp .env.example .env
```

3. Set your secret key and public host in `.env`:
```
SPAWNCLAW_SECRET=your-secure-random-secret-here
PUBLIC_HOST=203.0.113.50
```

**PUBLIC_HOST** must be the **server's public IP or hostname** (the machine where spawn-agent runs). This is the address clients use to connect to the instance gateway (e.g. `ws://PUBLIC_HOST:18790`). Use the VPS's public IP or a domain pointing to it—not your home/office network IP.

## Build Docker Runtime Image

From the project root:
```bash
cd docker-runtime
docker build -t spawnclaw-runtime .
cd ..
```

## Running

Development:
```bash
npm run dev
```

Production:
```bash
npm start
```

## API Endpoints

### POST /spawn
Creates a new Docker container running OpenClaw runtime.

**Headers:**
- `Authorization: Bearer <SPAWNCLAW_SECRET>`

**Body:**
```json
{
  "instanceId": "user-123-instance",
  "tgToken": "telegram-bot-token-here",
  "anthropicApiKey": "sk-ant-xxx",
  "memory": "512m",
  "cpus": "1",
  "gatewayPort": "18789",
  "gatewayBind": "0.0.0.0",
  "whatsappPhone": "+15555550123",
  "installDaemon": "false"
}
```

**AI Provider Options** (choose one):
- `anthropicApiKey`: Anthropic API key (recommended)
- `openaiApiKey`: OpenAI API key
- `geminiApiKey`: Google Gemini API key
- `zaiApiKey`: OpenCode Zen API key
- `aiGatewayApiKey`: Vercel AI Gateway API key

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

### POST /stop
Stops and removes a Docker container.

**Headers:**
- `Authorization: Bearer <SPAWNCLAW_SECRET>`

**Body:**
```json
{
  "instanceId": "user-123-instance"
}
```

**Response:**
```json
{
  "status": "stopped",
  "instanceId": "user-123-instance"
}
```

### GET /status/:id
Gets the status of a container.

**Headers:**
- `Authorization: Bearer <SPAWNCLAW_SECRET>`

**Response:**
```json
{
  "instanceId": "user-123-instance",
  "status": "running"
}
```

### GET /health
Health check endpoint (no auth required).

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-02-05T14:30:00.000Z"
}
```

## Security

- Protect with firewall: allow only Control Plane IP
- Use strong SPAWNCLAW_SECRET
- Never expose this API publicly
