#!/bin/bash

set -e

echo "Starting SpawnClaw OpenClaw Runtime..."

# Ensure PATH includes npm global bin and openclaw bin
export PATH="$HOME/.npm-global/bin:$HOME/.openclaw/bin:$PATH"

# Run setup if OpenClaw is not installed
if ! command -v openclaw &> /dev/null; then
  echo "OpenClaw not installed. Running setup..."
  /opt/openclaw/setup.sh
  export PATH="$HOME/.npm-global/bin:$HOME/.openclaw/bin:$PATH"
fi

# Configure OpenClaw if not already configured
if [ ! -f "$HOME/.openclaw/openclaw.json" ]; then
  echo "Configuring OpenClaw (non-interactive)..."

  ONBOARD_CMD="openclaw onboard --non-interactive --accept-risk --mode local"

  # OpenRouter API key rotation - pick one key from comma-separated list
  if [ -n "$OPENROUTER_API_KEYS" ]; then
    # Split by comma and pick random key
    IFS=',' read -ra KEYS <<< "$OPENROUTER_API_KEYS"
    KEY_COUNT=${#KEYS[@]}
    RANDOM_INDEX=$((RANDOM % KEY_COUNT))
    SELECTED_KEY="${KEYS[$RANDOM_INDEX]}"
    echo "Using OpenRouter API key $((RANDOM_INDEX + 1)) of $KEY_COUNT"
  elif [ -n "$OPENROUTER_API_KEY" ]; then
    SELECTED_KEY="$OPENROUTER_API_KEY"
  else
    echo "ERROR: OPENROUTER_API_KEY or OPENROUTER_API_KEYS is required"
    exit 1
  fi

  ONBOARD_CMD="$ONBOARD_CMD --auth-choice openrouter-api-key --openrouter-api-key \"$SELECTED_KEY\" --skip-skills"

  echo "Running: $ONBOARD_CMD"
  # Run onboard - may fail gateway connection test since gateway not started yet, that's OK
  eval $ONBOARD_CMD || true

  # Verify config was created
  if [ ! -f "$HOME/.openclaw/openclaw.json" ]; then
    echo "ERROR: OpenClaw onboard failed to create config"
    exit 1
  fi
  echo "OpenClaw configured successfully"
else
  echo "OpenClaw already configured."
fi

# Configure Telegram channel if token provided
if [ -n "$TG_BOT_TOKEN" ]; then
  echo "Configuring Telegram channel..."
  mkdir -p ~/.openclaw/credentials/telegram
  echo "$TG_BOT_TOKEN" > ~/.openclaw/credentials/telegram/bot-token
fi

# Log WhatsApp configuration
if [ -n "$WHATSAPP_PHONE" ]; then
  echo "WhatsApp phone number set for allowlist: $WHATSAPP_PHONE"
fi

GATEWAY_PORT=${GATEWAY_PORT:-18789}
# OpenClaw gateway accepts: loopback, lan, tailnet, auto, custom
# Always use "lan" for Docker (binds to 0.0.0.0 for external access)

echo "Starting OpenClaw Gateway on port $GATEWAY_PORT (bind: lan)..."
exec openclaw gateway --port $GATEWAY_PORT --bind lan
