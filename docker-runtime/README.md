# OpenClaw Runtime Docker Image

This Docker image is a bootstrapper that automatically installs OpenClaw on container startup.

## What it does

On container start, this image:
1. Clones the OpenClaw.ai repository
2. Installs npm dependencies
3. Starts the OpenClaw Gateway + Agent runtime

## Building

From the project root:
```bash
cd docker-runtime
docker build -t spawnclaw-runtime .
```

## Usage

The Spawn Agent API uses this image to create new instances:
```bash
docker run -d --name user-123-instance \
  --memory=512m --cpus=1 \
  -e TG_BOT_TOKEN=your-token-here \
  spawnclaw-runtime
```

## Configuration

Environment variables:
- `TG_BOT_TOKEN`: Telegram bot token for the instance

## Container Properties

- Non-root user (claw, UID 1001)
- Resource limits: configured at runtime
- Persistent volume: optional (for logs/data)
- OpenAI API key: can be injected for platform-owned $10 plan
