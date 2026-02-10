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

The Spawn Agent API uses this image to create new instances (with `--name` set to the instance ID so the dashboard shows status correctly).

**If you run the container manually** (e.g. for testing) and want the **user dashboard to show "Running"** instead of "Exited", the container **name must match the instance ID** from the dashboard:

1. In the dashboard, open your instance and copy its **instance ID** (from the URL or instance details).
2. Remove any old container with that name:  
   `docker rm -f <instance-id>`
3. Run with that name (no `--rm` so the name persists):
```bash
docker run -d --name <instance-id> \
  -e OPENROUTER_API_KEY=your-key \
  -e TG_BOT_TOKEN=your-token \
  -p 18789:18789 \
  spawnclaw-runtime
```

If you use `docker run` without `--name <instance-id>`, Docker assigns a random name and the platform still reports status for the previous container (often "exited").

## Configuration

Environment variables:
- `TG_BOT_TOKEN`: Telegram bot token for the instance

## Container Properties

- Non-root user (claw, UID 1001)
- Resource limits: configured at runtime
- Persistent volume: optional (for logs/data)
- OpenAI API key: can be injected for platform-owned $10 plan
