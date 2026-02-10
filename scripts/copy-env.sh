#!/usr/bin/env bash
# Copy root env templates to apps/api and spawn-agent. Run from repo root after clone.
set -e
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"
if [ ! -f spawnclaw-api.env ] || [ ! -f spawnclaw-spawn-agent.env ]; then
  echo "Missing spawnclaw-api.env or spawnclaw-spawn-agent.env in repo root. Create them from the repo (they are at repo root)." >&2
  exit 1
fi
mkdir -p apps/api spawn-agent
cp spawnclaw-api.env apps/api/.env
cp spawnclaw-spawn-agent.env spawn-agent/.env
# Ensure API port is 6702 so admin access works (UFW and NEXT_PUBLIC_API_URL expect 6702)
if grep -q '^PORT=3000' apps/api/.env 2>/dev/null; then
  sed -i.bak 's/^PORT=3000/PORT=6702/' apps/api/.env
  echo "Fixed PORT=3000 -> PORT=6702 in apps/api/.env so admin panel can connect."
fi
echo "Copied spawnclaw-api.env -> apps/api/.env and spawnclaw-spawn-agent.env -> spawn-agent/.env"
