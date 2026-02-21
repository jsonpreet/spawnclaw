#!/usr/bin/env bash
# Deploy SpawnClaw on VPS: pull latest code, rebuild Docker image, verify, restart services.
# Run from repo root: bash scripts/deploy-vps.sh
set -e

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

echo "=== SpawnClaw VPS Deploy ==="
echo ""

# 1. Pull latest code
echo "[1/4] Pulling latest code..."
git pull

# 2. Verify entrypoint has --skip-health
if ! grep -q 'skip-health' docker-runtime/entrypoint.sh; then
  echo "ERROR: docker-runtime/entrypoint.sh missing --skip-health. Is the repo up to date?"
  exit 1
fi
echo "[2/4] entrypoint.sh has --skip-health ✓"

# 3. Rebuild Docker image (no cache - ensures latest entrypoint is used)
echo "[3/4] Rebuilding spawnclaw-runtime image (--no-cache)..."
docker build --no-cache -t spawnclaw-runtime ./docker-runtime

# 4. Verify image contents
echo "[4/4] Verifying image..."
if ! docker run --rm spawnclaw-runtime grep -q 'skip-health' /opt/openclaw/entrypoint.sh 2>/dev/null; then
  echo "ERROR: Image does not contain --skip-health. Build may have failed."
  exit 1
fi
echo "Image verified ✓"
echo ""

echo "Deploy complete. Restart services if needed:"
echo "  pm2 restart spawn-agent spawnclaw-api"
echo ""
echo "New instances will use the updated image."
