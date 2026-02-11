#!/bin/bash
# Debug script for SpawnClaw instance network issues

echo "=== SpawnClaw Instance Network Diagnostics ==="
echo ""

# Find the most recent container
CONTAINER_ID=$(docker ps -a --format "{{.ID}} {{.Names}}" | grep -E "[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}" | head -1 | awk '{print $1}')

if [ -z "$CONTAINER_ID" ]; then
    echo "ERROR: No SpawnClaw container found"
    echo "Looking for containers..."
    docker ps -a --format "table {{.ID}}\t{{.Names}}\t{{.Status}}"
    exit 1
fi

CONTAINER_NAME=$(docker ps -a --format "{{.ID}} {{.Names}}" | grep "$CONTAINER_ID" | awk '{print $2}')

echo "Found container: $CONTAINER_NAME ($CONTAINER_ID)"
echo "Status: $(docker inspect -f '{{.State.Status}}' $CONTAINER_ID)"
echo ""

# Start container if stopped
if [ "$(docker inspect -f '{{.State.Status}}' $CONTAINER_ID)" != "running" ]; then
    echo "Container is not running. Starting it temporarily for diagnostics..."
    docker start $CONTAINER_ID
    sleep 3
fi

echo "=== 1. Testing DNS Resolution ==="
docker exec $CONTAINER_ID nslookup openrouter.ai 2>&1 || echo "DNS resolution failed"
echo ""

echo "=== 2. Testing Network Connectivity ==="
docker exec $CONTAINER_ID ping -c 3 8.8.8.8 2>&1 || echo "Ping to 8.8.8.8 failed"
echo ""

echo "=== 3. Testing HTTPS Connectivity to OpenRouter ==="
docker exec $CONTAINER_ID curl -I https://openrouter.ai 2>&1 || echo "HTTPS connection failed"
echo ""

echo "=== 4. Checking Container Network Mode ==="
docker inspect -f '{{.HostConfig.NetworkMode}}' $CONTAINER_ID
echo ""

echo "=== 5. Checking DNS Configuration ==="
docker exec $CONTAINER_ID cat /etc/resolv.conf 2>&1
echo ""

echo "=== 6. Testing OpenRouter API with Key ==="
echo "Enter your OpenRouter API key (or press Enter to skip):"
read -s OPENROUTER_KEY
if [ -n "$OPENROUTER_KEY" ]; then
    docker exec $CONTAINER_ID curl -s https://openrouter.ai/api/v1/models \
        -H "Authorization: Bearer $OPENROUTER_KEY" 2>&1 | head -20
else
    echo "Skipped API test"
fi
echo ""

echo "=== 7. Container Logs (last 50 lines) ==="
docker logs --tail 50 $CONTAINER_ID
echo ""

echo "=== Diagnostics Complete ==="
echo ""
echo "Common fixes:"
echo "1. If DNS fails: Add --dns 8.8.8.8 to docker run command"
echo "2. If network is isolated: Remove custom network settings"
echo "3. If firewall blocks: Check VPS firewall rules for outbound HTTPS"
echo "4. If all tests pass but onboard fails: Check OpenClaw logs inside container"
