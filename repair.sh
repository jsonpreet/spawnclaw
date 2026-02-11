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

# Ensure PUBLIC_HOST is set for correct Gateway URLs
if [ -f "spawn-agent/.env" ]; then
  if ! grep -q "PUBLIC_HOST" spawn-agent/.env; then
    HOST_IP=$(curl -s ifconfig.me)
    echo "PUBLIC_HOST=$HOST_IP" >> spawn-agent/.env
    echo "Added PUBLIC_HOST=$HOST_IP to spawn-agent/.env"
  fi
fi

echo "3. Rebuilding Docker runtime image (no cache)..."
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