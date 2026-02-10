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
echo "Copied spawnclaw-api.env -> apps/api/.env and spawnclaw-spawn-agent.env -> spawn-agent/.env"
