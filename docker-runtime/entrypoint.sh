#!/bin/bash

set -e

# Auto-detect container memory limit and set Node heap accordingly
# Prevents V8 from requesting more heap than the container allows (causes silent crash)
CONTAINER_MEM_BYTES=$(cat /sys/fs/cgroup/memory.max 2>/dev/null || cat /sys/fs/cgroup/memory/memory.limit_in_bytes 2>/dev/null || echo "0")
if [ "$CONTAINER_MEM_BYTES" != "max" ] && [ "$CONTAINER_MEM_BYTES" -gt 0 ] 2>/dev/null; then
  # Convert bytes to MB and use 70% for Node heap (balanced to avoid V8 OOM and Kernel OOM)
  HEAP_MB=$(( CONTAINER_MEM_BYTES / 1048576 * 70 / 100 ))
  [ "$HEAP_MB" -lt 256 ] && HEAP_MB=256
  [ "$HEAP_MB" -gt 4096 ] && HEAP_MB=4096
else
  HEAP_MB=700
fi
export NODE_OPTIONS="--max-old-space-size=$HEAP_MB"

echo "Starting SpawnClaw OpenClaw Runtime... (entrypoint v2 + --skip-health)"

# Ensure PATH includes npm global bin and openclaw bin
export PATH="$HOME/.npm-global/bin:$HOME/.openclaw/bin:$PATH"

# Keep requested model override, but do not expose it to onboarding.
# Some OpenClaw versions can consume OPENROUTER_MODEL during onboard and fail
# before writing config when the model/key combo cannot be validated.
REQUESTED_OPENROUTER_MODEL="${OPENROUTER_MODEL:-}"
if [ -n "$REQUESTED_OPENROUTER_MODEL" ]; then
  echo "Requested model override: $REQUESTED_OPENROUTER_MODEL"
  echo "Temporarily clearing OPENROUTER_MODEL during onboarding"
fi
unset OPENROUTER_MODEL

# Run setup if OpenClaw is not installed
if ! command -v openclaw &> /dev/null; then
  echo "OpenClaw not installed. Running setup..."
  /opt/openclaw/setup.sh
  export PATH="$HOME/.npm-global/bin:$HOME/.openclaw/bin:$PATH"
fi

# Configure OpenClaw if not already configured
if [ ! -f "$HOME/.openclaw/openclaw.json" ]; then
  echo "Configuring OpenClaw (non-interactive)..."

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

  # Debug: log masked OpenRouter key to verify it's passed (first 12 + last 4 chars)
  KEY_LEN=${#SELECTED_KEY}
  if [ "$KEY_LEN" -gt 16 ]; then
    KEY_PREVIEW="${SELECTED_KEY:0:12}...${SELECTED_KEY: -4}"
  else
    KEY_PREVIEW="(too short or empty)"
  fi
  echo "OpenRouter key received: $KEY_PREVIEW (len=$KEY_LEN)"

  # Run onboard with --skip-health: gateway isn't started yet (we start it after onboard)
  echo "Running: openclaw onboard --non-interactive --accept-risk --mode local --auth-choice openrouter-api-key --openrouter-api-key [REDACTED] --skip-skills --skip-health"
  echo "NODE_OPTIONS=$NODE_OPTIONS"

  tmpout=$(mktemp)
  set +e
  # Use tee so output appears in docker logs AND is captured (helps debug when redirect hides output)
  openclaw onboard --non-interactive --accept-risk --mode local \
    --auth-choice openrouter-api-key \
    --openrouter-api-key "$SELECTED_KEY" \
    --skip-skills \
    --skip-health 2>&1 | tee "$tmpout"
  ONBOARD_EXIT_CODE=${PIPESTATUS[0]}
  set -e
  ONBOARD_OUTPUT=$(cat "$tmpout")
  rm -f "$tmpout"

  echo "--- OpenClaw onboard output (exit code $ONBOARD_EXIT_CODE) ---"
  if [ -n "$ONBOARD_OUTPUT" ]; then
    echo "$ONBOARD_OUTPUT"
  else
    echo "(no stdout/stderr captured)"
    # Show any recent OpenClaw logs that might explain the failure
    shopt -s nullglob 2>/dev/null || true
    for log in /tmp/openclaw/openclaw-*.log "$HOME/.openclaw"/*.log; do
      [ -f "$log" ] && [ -r "$log" ] || continue
      echo "--- tail of $log ---"
      tail -n 50 "$log" 2>/dev/null || true
    done
    shopt -u nullglob 2>/dev/null || true
  fi
  echo "--- end onboard output ---"

  if [ ! -f "$HOME/.openclaw/openclaw.json" ]; then
    echo "ERROR: OpenClaw onboard failed to create config (exit code $ONBOARD_EXIT_CODE)"
    [ -z "$ONBOARD_OUTPUT" ] && echo "Tip: Empty output often means OpenRouter API key invalid/rejected, or network blocked from container."
    exit 1
  fi
  
  # Ensure the default model is set correctly (onboard sets it, but we enforce it here for clarity).
  # Apply requested model only after config exists to avoid onboarding regressions.
  if [ -n "$REQUESTED_OPENROUTER_MODEL" ]; then
    echo "Setting default model to $REQUESTED_OPENROUTER_MODEL..."
    openclaw config set agents.defaults.model.primary "$REQUESTED_OPENROUTER_MODEL"
  fi
  
  # Enable default plugins and features
  echo "Enabling default features..."
  node -e "
    const fs = require('fs');
    const configPath = '$HOME/.openclaw/openclaw.json';
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      
      // Enable memory-core plugin
      config.plugins = config.plugins || {};
      config.plugins.entries = config.plugins.entries || {};
      config.plugins.allow = Array.isArray(config.plugins.allow) ? config.plugins.allow : [];

      // Enable memory-core
      config.plugins.entries['memory-core'] = { enabled: true };
      if (!config.plugins.allow.includes('memory-core')) {
        config.plugins.allow.push('memory-core');
      }
      
      // Set memory slot
      config.plugins.slots = config.plugins.slots || {};
      config.plugins.slots.memory = 'memory-core';

      // Enable built-in browser tool
      config.browser = config.browser || {};
      config.browser.enabled = true;

      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      console.log('Enabled: memory-core plugin, browser tool');
    }
  "
  
  echo "OpenClaw configured successfully"
else
  echo "OpenClaw already configured."
  
  # Ensure model config matches requested override on restart if set.
  if [ -n "$REQUESTED_OPENROUTER_MODEL" ]; then
     CURRENT_MODEL=$(openclaw config get agents.defaults.model.primary 2>/dev/null || echo "")
     if [[ "$CURRENT_MODEL" != *"$REQUESTED_OPENROUTER_MODEL"* ]]; then
       echo "Updating default model to requested override: $REQUESTED_OPENROUTER_MODEL"
       openclaw config set agents.defaults.model.primary "$REQUESTED_OPENROUTER_MODEL"
     fi
  fi
fi

# Configure Telegram channel if token provided
if [ -n "$TG_BOT_TOKEN" ]; then
  echo "Configuring Telegram channel..."
  export TELEGRAM_BOT_TOKEN="$TG_BOT_TOKEN"
  CONFIG_FILE="$HOME/.openclaw/openclaw.json"

  # Write token and enable Telegram plugin (OpenClaw requires plugins.entries.telegram.enabled=true)
  if [ -f "$CONFIG_FILE" ]; then
    CRED_DIR="$HOME/.openclaw/credentials/telegram"
    mkdir -p "$CRED_DIR"
    printf '%s' "$TG_BOT_TOKEN" > "$CRED_DIR/bot-token"
    TG_TOKEN="$TG_BOT_TOKEN" CONFIG_PATH="$CONFIG_FILE" node -e "
      const fs = require('fs');
      const token = process.env.TG_TOKEN || '';
      const configPath = process.env.CONFIG_PATH || '';
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      config.channels = config.channels || {};
      config.channels.telegram = config.channels.telegram || {};
      config.channels.telegram.enabled = true;
      config.channels.telegram.botToken = token;
      config.plugins = config.plugins || {};
      config.plugins.entries = config.plugins.entries || {};
      config.plugins.entries.telegram = { ...config.plugins.entries.telegram, enabled: true };
      config.plugins.allow = Array.isArray(config.plugins.allow) ? config.plugins.allow : [];
      if (!config.plugins.allow.includes('telegram')) config.plugins.allow.push('telegram');
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    "
  fi
  
  # Apply doctor so "Telegram configured, not enabled yet" is resolved
  echo "Applying OpenClaw doctor to enable Telegram..."
  openclaw doctor --fix 2>/dev/null || true

  # Configure Open Mode AFTER doctor (so doctor doesn't revert it to pairing)
  if [ -n "$TELEGRAM_ALLOW_ALL" ]; then
    echo "DEBUG: TELEGRAM_ALLOW_ALL is set to '$TELEGRAM_ALLOW_ALL'"
    if [ "$TELEGRAM_ALLOW_ALL" = "true" ]; then
      echo "WARNING: Configuring Telegram with dmPolicy=open (no pairing required)"
      if [ -f "$CONFIG_FILE" ]; then
        node -e "
          const fs = require('fs');
          const config = JSON.parse(fs.readFileSync('$CONFIG_FILE', 'utf8'));
          config.channels = config.channels || {};
          config.channels.telegram = config.channels.telegram || {};
          config.channels.telegram.dmPolicy = 'open';
          config.channels.telegram.allowFrom = ['*'];
          fs.writeFileSync('$CONFIG_FILE', JSON.stringify(config, null, 2));
        "
        echo "Telegram dmPolicy set to 'open' - WARNING: This allows ANY user to message the bot!"
      fi
    fi
  fi
fi

# Configure Slack if tokens provided
if [ -n "$SLACK_BOT_TOKEN" ] && [ -n "$SLACK_APP_TOKEN" ]; then
  echo "Configuring Slack channel..."
  export SLACK_BOT_TOKEN="$SLACK_BOT_TOKEN"
  export SLACK_APP_TOKEN="$SLACK_APP_TOKEN"
  
  # Update openclaw.json to enable Slack
  CONFIG_FILE="$HOME/.openclaw/openclaw.json"
  if [ -f "$CONFIG_FILE" ]; then
    node -e "
      const fs = require('fs');
      const config = JSON.parse(fs.readFileSync('$CONFIG_FILE', 'utf8'));
      config.channels = config.channels || {};
      config.channels.slack = config.channels.slack || {};
      config.channels.slack.enabled = true;
      fs.writeFileSync('$CONFIG_FILE', JSON.stringify(config, null, 2));
    "
    echo "Slack channel configured"
  fi
fi

# Log WhatsApp configuration
if [ -n "$WHATSAPP_PHONE" ]; then
  echo "WhatsApp phone number set for allowlist: $WHATSAPP_PHONE"
fi

# Configure gateway token for authentication if provided
if [ -n "$GATEWAY_TOKEN" ]; then
  echo "Configuring gateway authentication token..."
  CONFIG_FILE="$HOME/.openclaw/openclaw.json"
  if [ -f "$CONFIG_FILE" ]; then
    node -e "
      const fs = require('fs');
      const config = JSON.parse(fs.readFileSync('$CONFIG_FILE', 'utf8'));
      config.gateway = config.gateway || {};
      config.gateway.auth = config.gateway.auth || {};
      config.gateway.auth.token = process.env.GATEWAY_TOKEN;
      config.gateway.auth.mode = 'token';
      fs.writeFileSync('$CONFIG_FILE', JSON.stringify(config, null, 2));
    "
    echo "Gateway token configured"
  fi
fi

GATEWAY_PORT=${GATEWAY_PORT:-18789}
# Apply any pending doctor fixes so channels (e.g. Telegram) show as enabled at gateway startup
# echo "Running final doctor check..."
# openclaw doctor --fix 2>/dev/null || true

# Force Open Mode at the very end to ensure it persists
if [ -n "$TELEGRAM_ALLOW_ALL" ] && [ "$TELEGRAM_ALLOW_ALL" = "true" ]; then
  echo "Enforcing Telegram Open Mode (dmPolicy=open)..."
  CONFIG_FILE="$HOME/.openclaw/openclaw.json"
  if [ -f "$CONFIG_FILE" ]; then
    node -e "
      const fs = require('fs');
      const config = JSON.parse(fs.readFileSync('$CONFIG_FILE', 'utf8'));
      if (config.channels && config.channels.telegram) {
        config.channels.telegram.dmPolicy = 'open';
        config.channels.telegram.allowFrom = ['*'];
        fs.writeFileSync('$CONFIG_FILE', JSON.stringify(config, null, 2));
      }
    "
  fi
fi

echo "Starting OpenClaw Gateway on port $GATEWAY_PORT (bind: lan)..."
exec openclaw gateway --port $GATEWAY_PORT --bind lan
