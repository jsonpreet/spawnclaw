#!/bin/bash

set -e

echo "Installing OpenClaw CLI..."

if command -v openclaw &> /dev/null; then
  echo "OpenClaw CLI already installed"
else
  echo "Configuring npm for global installs..."
  mkdir -p ~/.npm-global
  npm config set prefix '~/.npm-global'
  
  echo "Configuring git to use HTTPS instead of SSH..."
  git config --global url."https://github.com/".insteadOf git@github.com:
  git config --global url."https://".insteadOf git://
  git config --global url."https://".insteadOf ssh://git@
  
  echo "Installing via npm (skipping optional dependencies)..."
  npm install -g openclaw@latest --omit=optional
  
  export PATH="$HOME/.npm-global/bin:$PATH"
  echo "OpenClaw CLI installed successfully"
  echo "PATH updated: $PATH"
fi

echo "Configuring OpenClaw..."
echo "Configuring OpenClaw..."

echo "Configuring OpenClaw..."

ONBOARD_CMD="openclaw onboard --non-interactive --mode local"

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

GATEWAY_PORT=${GATEWAY_PORT:-18789}
GATEWAY_BIND=${GATEWAY_BIND:-0.0.0.0}

ONBOARD_CMD="$ONBOARD_CMD --gateway-port $GATEWAY_PORT --gateway-bind $GATEWAY_BIND"

if [ -n "$TG_BOT_TOKEN" ]; then
  echo "Setting Telegram bot token..."
fi

if [ "$INSTALL_DAEMON" = "true" ]; then
  ONBOARD_CMD="$ONBOARD_CMD --install-daemon"
fi

eval $ONBOARD_CMD

echo "OpenClaw configuration complete"
