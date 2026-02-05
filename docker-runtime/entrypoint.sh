#!/bin/bash

set -e

echo "Starting SpawnClaw OpenClaw Runtime..."

if [ ! -f "$HOME/.openclaw/openclaw.json" ]; then
  echo "OpenClaw not configured. Running setup..."
  /opt/openclaw/setup.sh
  
  export PATH="$HOME/.npm-global/bin:$PATH"  
  echo "Configuring OpenClaw (non-interactive)..."  
  ONBOARD_CMD="openclaw onboard --non-interactive --accept-risk --mode local"  
  if [ -n "$ANTHROPIC_API_KEY" ]; then
    ONBOARD_CMD="$ONBOARD_CMD --auth-choice anthropic-api-key --anthropic-api-key \"$ANTHROPIC_API_KEY\""
  elif [ -n "$OPENAI_API_KEY" ]; then
    ONBOARD_CMD="$ONBOARD_CMD --auth-choice openai-api-key --openai-api-key \"$OPENAI_API_KEY\""
  elif [ -n "$GEMINI_API_KEY" ]; then
    ONBOARD_CMD="$ONBOARD_CMD --auth-choice gemini-api-key --gemini-api-key \"$GEMINI_API_KEY\""
  elif [ -n "$ZAI_API_KEY" ]; then
    ONBOARD_CMD="$ONBOARD_CMD --auth-choice zai-api-key --zai-api-key \"$ZAI_API_KEY\""
  elif [ -n "$AI_GATEWAY_API_KEY" ]; then
    ONBOARD_CMD="$ONBOARD_CMD --auth-choice ai-gateway-api-key --ai-gateway-api-key \"$AI_GATEWAY_API_KEY\""
  fi
  
  ONBOARD_CMD="$ONBOARD_CMD --gateway-port ${GATEWAY_PORT:-18789} --gateway-bind ${GATEWAY_BIND:-0.0.0.0} --skip-skills"
  
  echo "Running: $ONBOARD_CMD"
  eval $ONBOARD_CMD
else
  echo "OpenClaw already configured. Skipping setup."
fi

export PATH="$HOME/.openclaw/bin:$PATH"

if [ -n "$TG_BOT_TOKEN" ]; then
  echo "Configuring Telegram channel..."
  mkdir -p ~/.openclaw/credentials/telegram
  echo "$TG_BOT_TOKEN" > ~/.openclaw/credentials/telegram/bot-token
fi

if [ -n "$WHATSAPP_PHONE" ]; then
  echo "WhatsApp phone number set for allowlist: $WHATSAPP_PHONE"
fi

GATEWAY_PORT=${GATEWAY_PORT:-18789}
GATEWAY_BIND=${GATEWAY_BIND:-0.0.0.0}

echo "Starting OpenClaw Gateway on $GATEWAY_BIND:$GATEWAY_PORT..."
exec openclaw gateway --port $GATEWAY_PORT --bind $GATEWAY_BIND
