#!/bin/bash
# repair.sh - Fix SpawnClaw installation state

echo "=== SpawnClaw Repair Script ==="
echo "1. Updating codebase..."
git pull

echo "2. Configuring environment..."
# Ensure dependencies are installed for Main API (required for ws support)
echo "Installing API dependencies using pnpm..."
cd apps/api
# Use pnpm if available, otherwise fallback to npm but try to handle workspace issues
if command -v pnpm &> /dev/null; then
    pnpm add ws
else
    # Try to install pnpm first
    npm install -g pnpm
    pnpm add ws || npm install ws --no-save --ignore-scripts --legacy-peer-deps
fi
cd ../..

echo "3. Fixing environment configuration..."
# Ensure DYNAMIC_ENVIRONMENT_ID is set in API env files (fixes JWT verification error)
# We append to both .env and .env.local (if exists) to be safe
ENV_ID="a4e71ff4-ddcd-49f8-a27b-3e88d539abf7"
cd apps/api
if ! grep -q "DYNAMIC_ENVIRONMENT_ID" .env; then
  echo "DYNAMIC_ENVIRONMENT_ID=$ENV_ID" >> .env
  echo "Added DYNAMIC_ENVIRONMENT_ID to .env"
fi
if [ -f ".env.local" ]; then
  if ! grep -q "DYNAMIC_ENVIRONMENT_ID" .env.local; then
    echo "DYNAMIC_ENVIRONMENT_ID=$ENV_ID" >> .env.local
    echo "Added DYNAMIC_ENVIRONMENT_ID to .env.local"
  fi
fi
cd ../..

echo "4. Rebuilding Docker runtime image (no cache)..."
cd docker-runtime
docker build --no-cache -t spawnclaw-runtime .
cd ..

echo "3. Restarting services..."
# Try to restart API and Agent. We try multiple names in case PM2 naming varies.
pm2 restart api || pm2 restart spawnclaw-api || echo "API restart failed (might not be running under PM2)"
pm2 restart spawn-agent || echo "Spawn Agent restart failed"

echo "4. Checking status..."
pm2 list

echo "=== Repair Complete ==="
echo "Please delete your broken instance and create a new one."
echo "The new instance will use the updated code and Docker image."