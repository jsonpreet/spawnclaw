SpawnClaw v1 — Infrastructure & Execution Roadmap

Goal: Build a crypto-native platform that can spawn AI agent instances in under 1 minute using Docker, controlled via an API, and triggered from a frontend dashboard.

This document is intentionally infra-first. No marketing, no token hype. Just how things actually work.

⸻

0. Core Architecture (High Level)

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

Key rule: Frontend never executes shell commands. Only APIs talk to infra.

⸻

1. VPS Layout

VPS A — Control Plane

Used for:
	•	Next.js frontend
	•	Backend APIs
	•	Wallet auth
	•	Payments (later)
	•	User dashboard

Stack:
	•	Node.js / Next.js
	•	HTTPS (Nginx / Caddy)
	•	Database (SQLite/Postgres)

VPS B — Compute Plane

Used for:
	•	Docker runtime
	•	SpawnClaw instances
	•	Telegram bots

Stack:
	•	Docker
	•	Docker Compose
	•	Spawn Agent (API service)

You can start with one VPS for both, but separation is recommended.

⸻

2. Docker Runtime (SpawnClaw Instance)

Each user instance = 1 Docker container that bootstraps OpenClaw from your own repository.

Important: SpawnClaw instances are NOT empty containers. They are self-installing OpenClaw runtimes.

What happens on container start
	1.	Container boots
	2.	git clone your OpenClaw.ai repository
	3.	Installs dependencies
	4.	Loads config (models, API keys, limits)
	5.	Starts OpenClaw Gateway + Agent runtime

This guarantees every instance is reproducible and versioned.

Properties
	•	Non-root user
	•	CPU & RAM limits
	•	Persistent volume
	•	OpenAI API key injected (platform-owned for $10 plan)
	•	Selected small models only
	•	Gateway endpoint exposed internally

⸻

3. Docker Image (OpenClaw Runtime Image)

This Docker image is a bootstrapper, not the full app baked in.

Responsibilities
	•	Install system deps
	•	Clone OpenClaw repo
	•	Install OpenClaw packages
	•	Start OpenClaw Gateway

Dockerfile (Bootstrap Style)

FROM node:20-alpine

WORKDIR /opt/openclaw

RUN apk add --no-cache git bash

RUN addgroup -g 1001 claw && adduser -D -u 1001 -G claw claw
USER claw

CMD ["bash", "-c", "git clone https://github.com/OPENCLAW/openclaw.git . && npm install && npm run start"]

You control the OpenClaw repo version via branch or tag.

⸻

4. Spawn Agent (Infra Controller API)

The Spawn Agent is a small API running on the compute VPS.

Its job:
	•	Receive authenticated requests
	•	Run Docker commands
	•	Return status

Why this exists
	•	No SSH from frontend
	•	No shell execution from browser
	•	Secure, auditable infra control

Example API

POST /spawn
POST /stop
GET  /status/:id

Only the control plane can call this API.

⸻

5. Spawn Agent — Minimal Implementation

import express from "express";
import { exec } from "child_process";

const app = express();
app.use(express.json());

const SECRET = process.env.SPAWNCLAW_SECRET;

app.post("/spawn", (req, res) => {
  if (req.headers.authorization !== `Bearer ${SECRET}`) {
    return res.status(403).json({ error: "Forbidden" });
  }

  const { instanceId, tgToken } = req.body;

  exec(`docker run -d --name ${instanceId} \
    --memory=512m --cpus=1 \
    -e TG_BOT_TOKEN=${tgToken} \
    spawnclaw-runtime`, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ status: "running", instanceId });
    });
});

app.listen(4000);

Protect with firewall: allow only Control Plane IP.

⸻

6. Frontend → Backend → Infra Flow (With User Permissions)

Step-by-step
	1.	User clicks Create Instance
	2.	Frontend opens Instance Setup Wizard
	3.	User selects:
	•	Activator type (default: General)
	•	Channel: Telegram
	•	Provides Telegram Bot Token
	4.	Frontend submits config to backend
	5.	Backend validates:
	•	Wallet connected
	•	$10 package paid
	•	No active instance
	6.	Backend calls Spawn Agent API with config
	7.	Docker container is created
	8.	Container installs OpenClaw automatically
	9.	OpenClaw Gateway starts
	10.	Gateway endpoint is returned
	11.	Backend stores gateway URL + instance metadata
	12.	Frontend shows “Instance Ready”

⸻

7. Backend API (Control Plane)

Example endpoint:

POST /api/instances/create

Payload Example

{
  "activator": "general",
  "channel": "telegram",
  "telegramBotToken": "xxx"
}

Responsibilities
	•	Validate user & payment
	•	Generate instance ID
	•	Choose compute VPS
	•	Call spawn-agent with full config
	•	Store:
	•	instanceId
	•	gatewayEndpoint
	•	selected models
	•	channel config

⸻

8. Gateway & Telegram Integration (v1)

OpenClaw Gateway

Each instance exposes an internal Gateway API:

POST /gateway/message
GET  /gateway/health

This gateway:
	•	routes messages to agents
	•	logs usage
	•	enforces limits

Telegram Flow
	1.	User provides Telegram Bot Token
	2.	Token injected as env var
	3.	OpenClaw connects Telegram → Gateway
	4.	Messages flow through Gateway

Gateway endpoint is saved in Control Plane DB.

⸻

9. Resource Limits (Starter $10 Package)

Initial limits (example):
	•	RAM: 512 MB
	•	CPU: 1 core
	•	AI models: small / mini only
	•	One instance per user
	•	Auto-sleep after idle

These limits are enforced via Docker flags.

⸻

10. Roadmap (Execution Order)

Phase 1 — Infra Proof (Week 1)
	•	Spawn Agent API
	•	Docker runtime
	•	Manual spawning

Phase 2 — Control Plane (Week 2)
	•	Backend API
	•	Instance DB
	•	Status polling

Phase 3 — UI (Week 3)
	•	Landing page
	•	Wallet auth
	•	Dashboard

Phase 4 — Payments (Week 4)
	•	Token deposit check
	•	$10 gate
	•	Usage tracking

⸻

11. What This Enables Later (Not v1)
	•	Multiple packages
	•	Dedicated VPS per user
	•	Skill marketplace
	•	Crypto-specific agents
	•	Multi-region compute

⸻

Final Notes

If this document works in practice, SpawnClaw works.

Everything else — landing pages, tokens, marketing — is just a wrapper around this infra.

Build this first. Ship fast. Iterate.



🧭 Instance Creation = Wizard (Not a Button)

You were also right here.

“Create Instance” is NOT a single click.

It’s a wizard:

Step 1 — Choose Activator
	•	General (v1 default)
	•	(Later: crypto-researcher, alerts, etc.)

Step 2 — Choose Channel
	•	Telegram (only option in v1)

Step 3 — Provide Permissions
	•	Telegram Bot Token
	•	Confirm resource limits

Step 4 — Spawn
	•	Backend triggers spawn-agent
	•	Docker installs OpenClaw
	•	Gateway starts
	•	Status updates

This flow is now written into the doc.

⸻

🔐 Why This Design Is Correct

Because it gives you:
	•	Versioned OpenClaw runtime
	•	Hotfixes by updating repo
	•	Clean separation:
	•	Control Plane ≠ Compute Plane
	•	Gateway ≠ UI
	•	Ability to add skills later without redeploying infra
	•	Real “Spawn in 1 minute” credibility

This is how Render, Fly.io, Railway actually work internally.
