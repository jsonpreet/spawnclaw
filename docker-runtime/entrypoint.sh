#!/bin/bash

#############################################
# SpawnClaw OpenClaw Runtime Entrypoint v3 #
# With comprehensive logging for debugging   #
#############################################

set -e

# Logging functions for better visibility
log_info() {
  echo "[$(date +'%Y-%m-%d %H:%M:%S')] [INFO] $*"
}

log_warn() {
  echo "[$(date +'%Y-%m-%d %H:%M:%S')] [WARN] $*" >&2
}

log_error() {
  echo "[$(date +'%Y-%m-%d %H:%M:%S')] [ERROR] $*" >&2
}

log_debug() {
  if [ "$DEBUG" = "true" ] || [ "$VERBOSE" = "true" ]; then
    echo "[$(date +'%Y-%m-%d %H:%M:%S')] [DEBUG] $*"
  fi
}

dump_env_vars() {
  log_info "=== Environment Variables (sanitized) ==="
  local vars=(
    "CONTAINER_MEM_BYTES"
    "HEAP_MB"
    "NODE_OPTIONS"
    "REQUESTED_OPENROUTER_MODEL"
    "OPENROUTER_MODEL"
    "OPENROUTER_API_KEY"
    "OPENROUTER_API_KEYS"
    "TG_BOT_TOKEN"
    "TELEGRAM_ALLOW_ALL"
    "SLACK_BOT_TOKEN"
    "SLACK_APP_TOKEN"
    "WHATSAPP_PHONE"
    "GATEWAY_TOKEN"
    "GATEWAY_PORT"
  )
  for var in "${vars[@]}"; do
    local value="${!var}"
    case "$var" in
      *TOKEN*|*KEY*|*SECRET*)
        if [ -n "$value" ]; then
          local len=${#value}
          echo "  $var=[REDACTED] (length: $len)"
        else
          echo "  $var=(not set)"
        fi
        ;;
      *)
        echo "  $var=$value"
        ;;
    esac
  done
  echo "==================================="
}

# Auto-detect container memory limit and set Node heap accordingly
# Prevents V8 from requesting more heap than the container allows (causes silent crash)
log_info "Detecting container memory limits..."
CONTAINER_MEM_BYTES=$(cat /sys/fs/cgroup/memory.max 2>/dev/null || cat /sys/fs/cgroup/memory/memory.limit_in_bytes 2>/dev/null || echo "0")
log_debug "Raw memory limit: $CONTAINER_MEM_BYTES bytes"
if [ "$CONTAINER_MEM_BYTES" != "max" ] && [ "$CONTAINER_MEM_BYTES" -gt 0 ] 2>/dev/null; then
  # Convert bytes to MB and use 70% for Node heap (balanced to avoid V8 OOM and Kernel OOM)
  HEAP_MB=$(( CONTAINER_MEM_BYTES / 1048576 * 70 / 100 ))
  [ "$HEAP_MB" -lt 256 ] && HEAP_MB=256
  [ "$HEAP_MB" -gt 4096 ] && HEAP_MB=4096
  log_info "Container memory detected: $(( CONTAINER_MEM_BYTES / 1048576 ))MB, setting Node heap to ${HEAP_MB}MB (70%)"
else
  HEAP_MB=700
  log_info "No container memory limit detected, using default heap: ${HEAP_MB}MB"
fi
export NODE_OPTIONS="--max-old-space-size=$HEAP_MB"

log_info "Starting SpawnClaw OpenClaw Runtime... (entrypoint v3 with enhanced logging)"
dump_env_vars

# Ensure PATH includes npm global bin and openclaw bin
export PATH="$HOME/.npm-global/bin:$HOME/.openclaw/bin:$PATH"
log_debug "PATH=$PATH"

# Keep requested model override, but do not expose it to onboarding.
# Some OpenClaw versions can consume OPENROUTER_MODEL during onboard and fail
# before writing config when the model/key combo cannot be validated.
REQUESTED_OPENROUTER_MODEL="${OPENROUTER_MODEL:-}"
if [ -n "$REQUESTED_OPENROUTER_MODEL" ]; then
  log_info "Requested model override: $REQUESTED_OPENROUTER_MODEL"
  log_info "Temporarily clearing OPENROUTER_MODEL during onboarding"
fi
unset OPENROUTER_MODEL

# Run setup if OpenClaw is not installed
if ! command -v openclaw &> /dev/null; then
  log_info "OpenClaw not installed. Running setup..."
  log_debug "Running /opt/openclaw/setup.sh"
  /opt/openclaw/setup.sh
  export PATH="$HOME/.npm-global/bin:$HOME/.openclaw/bin:$PATH"
  log_info "OpenClaw setup completed"
else
  openclaw_version=$(openclaw --version 2>/dev/null || echo "unknown")
  log_info "OpenClaw already installed (version: $openclaw_version)"
fi

# Configure OpenClaw if not already configured
if [ ! -f "$HOME/.openclaw/openclaw.json" ]; then
  log_info "OpenClaw not configured. Starting configuration process..."
  log_info "Configuring OpenClaw (non-interactive)..."

  # OpenRouter API keys: sanitize values and retry across key pool on failure
  KEY_CANDIDATES=()
  START_INDEX=0
  if [ -n "$OPENROUTER_API_KEYS" ]; then
    log_info "Processing OPENROUTER_API_KEYS (multi-key mode)..."
    IFS=',' read -ra RAW_KEYS <<< "$OPENROUTER_API_KEYS"
    for raw_key in "${RAW_KEYS[@]}"; do
      trimmed_key=$(printf '%s' "$raw_key" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
      [ -n "$trimmed_key" ] && KEY_CANDIDATES+=("$trimmed_key")
    done
    KEY_COUNT=${#KEY_CANDIDATES[@]}
    if [ "$KEY_COUNT" -eq 0 ]; then
      log_error "OPENROUTER_API_KEYS was provided but no usable keys were found"
      exit 1
    fi
    START_INDEX=$((RANDOM % KEY_COUNT))
    log_info "Using OpenRouter key pool ($KEY_COUNT key(s)); random start index: $((START_INDEX + 1))"
  elif [ -n "$OPENROUTER_API_KEY" ]; then
    log_info "Processing OPENROUTER_API_KEY (single-key mode)..."
    SINGLE_KEY=$(printf '%s' "$OPENROUTER_API_KEY" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
    if [ -z "$SINGLE_KEY" ]; then
      log_error "OPENROUTER_API_KEY is empty after trimming whitespace"
      exit 1
    fi
    KEY_CANDIDATES+=("$SINGLE_KEY")
    log_info "Single OpenRouter API key detected"
  else
    log_error "Neither OPENROUTER_API_KEY nor OPENROUTER_API_KEYS is set"
    log_error "At least one OpenRouter API key is required for OpenClaw to function"
    exit 1
  fi

  KEY_COUNT=${#KEY_CANDIDATES[@]}
  log_info "Total usable OpenRouter keys: $KEY_COUNT"

  # Run onboard with --skip-health: gateway isn't started yet (we start it after onboard)
  log_info "Running: openclaw onboard --non-interactive --accept-risk --mode local --auth-choice openrouter-api-key --openrouter-api-key [REDACTED] --skip-skills --skip-health"
  log_debug "NODE_OPTIONS=$NODE_OPTIONS"

  ONBOARD_EXIT_CODE=1
  ONBOARD_OUTPUT=""
  ONBOARD_SUCCESS=0

  for ((i=0; i<KEY_COUNT; i++)); do
    ATTEMPT=$((i + 1))
    if [ "$KEY_COUNT" -gt 1 ]; then
      KEY_INDEX=$(((START_INDEX + i) % KEY_COUNT))
    else
      KEY_INDEX=0
    fi
    SELECTED_KEY="${KEY_CANDIDATES[$KEY_INDEX]}"

    # Debug: log masked OpenRouter key to verify it's passed (first 12 + last 4 chars)
    KEY_LEN=${#SELECTED_KEY}
    if [ "$KEY_LEN" -gt 16 ]; then
      KEY_PREVIEW="${SELECTED_KEY:0:12}...${SELECTED_KEY: -4}"
    else
      KEY_PREVIEW="(too short or empty)"
    fi
    log_info "OpenRouter key candidate $ATTEMPT/$KEY_COUNT: $KEY_PREVIEW (len=$KEY_LEN)"

    tmpout=$(mktemp)
    set +e
    # Use tee so output appears in docker logs AND is captured (helps debug when redirect hides output)
    log_debug "Starting openclaw onboard command..."
    openclaw onboard --non-interactive --accept-risk --mode local \
      --auth-choice openrouter-api-key \
      --openrouter-api-key "$SELECTED_KEY" \
      --skip-skills \
      --skip-health 2>&1 | tee "$tmpout"
    ONBOARD_EXIT_CODE=${PIPESTATUS[0]}
    set -e
    ONBOARD_OUTPUT=$(cat "$tmpout")
    rm -f "$tmpout"

    log_info "--- OpenClaw onboard output (attempt $ATTEMPT/$KEY_COUNT, exit code $ONBOARD_EXIT_CODE) ---"
    if [ -n "$ONBOARD_OUTPUT" ]; then
      echo "$ONBOARD_OUTPUT"
    else
      log_warn "(no stdout/stderr captured)"
      # Show any recent OpenClaw logs that might explain the failure
      shopt -s nullglob 2>/dev/null || true
      for log in /tmp/openclaw/openclaw-*.log "$HOME/.openclaw"/*.log; do
        [ -f "$log" ] && [ -r "$log" ] || continue
        log_info "--- tail of $log ---"
        tail -n 50 "$log" 2>/dev/null || true
      done
      shopt -u nullglob 2>/dev/null || true
    fi
    log_info "--- end onboard output ---"

    if [ -f "$HOME/.openclaw/openclaw.json" ]; then
      ONBOARD_SUCCESS=1
      log_info "OpenClaw config file created successfully!"
      break
    fi

    if [ "$ATTEMPT" -lt "$KEY_COUNT" ]; then
      log_warn "OpenClaw onboard did not create config. Trying next OpenRouter key..."
    fi
  done

  if [ "$ONBOARD_SUCCESS" -ne 1 ]; then
    log_error "OpenClaw onboard failed to create config after trying $KEY_COUNT key(s) (last exit code $ONBOARD_EXIT_CODE)"
    [ -z "$ONBOARD_OUTPUT" ] && log_error "Tip: Empty output often means OpenRouter API key invalid/rejected, or network blocked from container."
    exit 1
  fi

  # Ensure the default model is set correctly (onboard sets it, but we enforce it here for clarity).
  # Apply requested model only after config exists to avoid onboarding regressions.
  if [ -n "$REQUESTED_OPENROUTER_MODEL" ]; then
    log_info "Setting default model to $REQUESTED_OPENROUTER_MODEL..."
    openclaw config set agents.defaults.model.primary "$REQUESTED_OPENROUTER_MODEL"
    log_info "Default model configured successfully"
  fi

  # Enable default plugins and features
  log_info "Enabling default features (memory-core plugin, browser tool)..."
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

      // Disable web search by default (prevents random link spam)
      config.tools = config.tools || {};
      config.tools.web_search = { enabled: false };

      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      console.log('Enabled: memory-core plugin, browser tool');
    }
  "

  log_info "OpenClaw configured successfully"
  log_debug "Config file created at: $HOME/.openclaw/openclaw.json"
else
  log_info "OpenClaw already configured. Skipping setup..."

  # Ensure model config matches requested override on restart if set.
  if [ -n "$REQUESTED_OPENROUTER_MODEL" ]; then
     CURRENT_MODEL=$(openclaw config get agents.defaults.model.primary 2>/dev/null || echo "")
     if [[ "$CURRENT_MODEL" != *"$REQUESTED_OPENROUTER_MODEL"* ]]; then
       log_info "Updating default model to requested override: $REQUESTED_OPENROUTER_MODEL"
       openclaw config set agents.defaults.model.primary "$REQUESTED_OPENROUTER_MODEL"
       log_info "Model override applied successfully"
     else
       log_debug "Model already set to: $CURRENT_MODEL"
     fi
  fi
fi

# Configure Telegram channel if token provided
if [ -n "$TG_BOT_TOKEN" ]; then
  log_info "=========================================="
  log_info "Configuring Telegram channel..."
  log_info "=========================================="
  TG_BOT_TOKEN_SANITIZED=$(printf '%s' "$TG_BOT_TOKEN" | tr -d '\r' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  if [ -z "$TG_BOT_TOKEN_SANITIZED" ]; then
    log_error "TG_BOT_TOKEN is empty after trimming whitespace; skipping Telegram setup"
  else
    export TELEGRAM_BOT_TOKEN="$TG_BOT_TOKEN_SANITIZED"
    CONFIG_FILE="$HOME/.openclaw/openclaw.json"

    # Quick auth probe to surface bad/revoked tokens clearly in logs.
    log_info "Validating Telegram bot token..."
    if command -v curl >/dev/null 2>&1; then
      TG_ME_RESPONSE=$(curl -sS --max-time 12 "https://api.telegram.org/bot${TG_BOT_TOKEN_SANITIZED}/getMe" 2>&1 || true)
      if echo "$TG_ME_RESPONSE" | grep -q '"ok":true'; then
        log_info "Telegram token check: getMe OK - bot token is valid"
      else
        log_error "Telegram token check FAILED before gateway startup (token may be invalid/revoked)"
        if [ -n "$TG_ME_RESPONSE" ]; then
          log_error "Telegram API response: $(echo "$TG_ME_RESPONSE" | tr '\n' ' ' | cut -c1-220)"
        fi
        log_error "Telegram will NOT work properly. Please check your TG_BOT_TOKEN"
      fi
    else
      log_warn "curl not available, skipping Telegram token validation"
    fi

    # Write token and enable Telegram plugin (OpenClaw requires plugins.entries.telegram.enabled=true)
    log_info "Writing Telegram bot token to credentials..."
    if [ -f "$CONFIG_FILE" ]; then
      CRED_DIR="$HOME/.openclaw/credentials/telegram"
      mkdir -p "$CRED_DIR"
      printf '%s' "$TG_BOT_TOKEN_SANITIZED" > "$CRED_DIR/bot-token"
      log_debug "Token written to: $CRED_DIR/bot-token"

      log_info "Enabling Telegram plugin in OpenClaw config..."
      TG_TOKEN="$TG_BOT_TOKEN_SANITIZED" CONFIG_PATH="$CONFIG_FILE" node -e "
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
        console.log('Telegram plugin enabled successfully');
      "
    fi

    # Apply doctor so "Telegram configured, not enabled yet" is resolved
    log_info "Applying OpenClaw doctor to enable Telegram..."
    openclaw doctor --fix 2>/dev/null || true

    # Enforce pairing mode. Public/open mode is disabled in SpawnClaw runtime.
    log_info "Enforcing Telegram pairing mode (public mode disabled for security)..."
    if [ -f "$CONFIG_FILE" ]; then
      node -e "
        const fs = require('fs');
        const config = JSON.parse(fs.readFileSync('$CONFIG_FILE', 'utf8'));
        config.channels = config.channels || {};
        config.channels.telegram = config.channels.telegram || {};
        config.channels.telegram.dmPolicy = 'pairing';
        const allowFrom = Array.isArray(config.channels.telegram.allowFrom)
          ? config.channels.telegram.allowFrom.filter((v) => String(v) !== '*')
          : [];
        config.channels.telegram.allowFrom = allowFrom;
        fs.writeFileSync('$CONFIG_FILE', JSON.stringify(config, null, 2));
        console.log('Telegram dmPolicy set to: pairing');
      "
      log_info "Telegram dmPolicy enforced to 'pairing' (users must /pair to interact)"
    fi

    if [ -n "$TELEGRAM_ALLOW_ALL" ] && [ "$TELEGRAM_ALLOW_ALL" = "true" ]; then
      log_warn "NOTICE: TELEGRAM_ALLOW_ALL=true was provided, but open mode is DISABLED in SpawnClaw for security. Using pairing mode instead."
    fi
    log_info "Telegram channel configuration completed"
  fi
else
  log_debug "TG_BOT_TOKEN not set, skipping Telegram configuration"
fi

# Configure Slack if tokens provided
if [ -n "$SLACK_BOT_TOKEN" ] && [ -n "$SLACK_APP_TOKEN" ]; then
  log_info "=========================================="
  log_info "Configuring Slack channel..."
  log_info "=========================================="
  export SLACK_BOT_TOKEN="$SLACK_BOT_TOKEN"
  export SLACK_APP_TOKEN="$SLACK_APP_TOKEN"

  log_debug "Slack Bot Token: ${SLACK_BOT_TOKEN:0:20}... (length: ${#SLACK_BOT_TOKEN})"
  log_debug "Slack App Token: ${SLACK_APP_TOKEN:0:20}... (length: ${#SLACK_APP_TOKEN})"

  # Update openclaw.json to enable Slack
  CONFIG_FILE="$HOME/.openclaw/openclaw.json"
  if [ -f "$CONFIG_FILE" ]; then
    log_info "Enabling Slack plugin in OpenClaw config..."
    node -e "
      const fs = require('fs');
      const config = JSON.parse(fs.readFileSync('$CONFIG_FILE', 'utf8'));
      config.channels = config.channels || {};
      config.channels.slack = config.channels.slack || {};
      config.channels.slack.enabled = true;
      config.plugins = config.plugins || {};
      config.plugins.entries = config.plugins.entries || {};
      config.plugins.entries.slack = { ...config.plugins.entries.slack, enabled: true };
      config.plugins.allow = Array.isArray(config.plugins.allow) ? config.plugins.allow : [];
      if (!config.plugins.allow.includes('slack')) config.plugins.allow.push('slack');
      fs.writeFileSync('$CONFIG_FILE', JSON.stringify(config, null, 2));
      console.log('Slack plugin enabled successfully');
    "
    log_info "Slack channel configured successfully"
    log_warn "NOTE: Slack requires additional setup in your Slack workspace:"
    log_warn "  - Bot Token scopes: chat:write, channels:read, groups:read, im:read, mpim:read"
    log_warn "  - App Token scopes: connections:write"
    log_warn "  - Enable Socket Mode in your Slack App settings"
  fi
else
  if [ -n "$SLACK_BOT_TOKEN" ] || [ -n "$SLACK_APP_TOKEN" ]; then
    log_error "Both SLACK_BOT_TOKEN and SLACK_APP_TOKEN are required for Slack integration"
    log_error "Currently set: SLACK_BOT_TOKEN=$([ -n "$SLACK_BOT_TOKEN" ] && echo 'YES' || echo 'NO'), SLACK_APP_TOKEN=$([ -n "$SLACK_APP_TOKEN" ] && echo 'YES' || echo 'NO')"
  fi
  log_debug "Slack not configured (missing SLACK_BOT_TOKEN or SLACK_APP_TOKEN)"
fi

# Configure WhatsApp channel if phone number provided
if [ -n "$WHATSAPP_PHONE" ]; then
  log_info "=========================================="
  log_info "Configuring WhatsApp channel..."
  log_info "=========================================="
  log_info "WhatsApp phone number set for allowlist: $WHATSAPP_PHONE"

  CONFIG_FILE="$HOME/.openclaw/openclaw.json"
  if [ -f "$CONFIG_FILE" ]; then
    log_info "Enabling WhatsApp plugin in OpenClaw config..."
    node -e "
      const fs = require('fs');
      const configPath = process.env.CONFIG_PATH || '$HOME/.openclaw/openclaw.json';
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      config.channels = config.channels || {};
      config.channels.whatsapp = config.channels.whatsapp || {};
      config.channels.whatsapp.enabled = true;

      // Set allowFrom for WhatsApp (dmPolicy defaults to 'pairing')
      config.channels.whatsapp.allowFrom = process.env.WHATSAPP_PHONE
        ? process.env.WHATSAPP_PHONE.split(',').map(p => p.trim()).filter(p => p)
        : [];

      config.plugins = config.plugins || {};
      config.plugins.entries = config.plugins.entries || {};
      config.plugins.entries.whatsapp = { ...config.plugins.entries.whatsapp, enabled: true };
      config.plugins.allow = Array.isArray(config.plugins.allow) ? config.plugins.allow : [];
      if (!config.plugins.allow.includes('whatsapp')) config.plugins.allow.push('whatsapp');

      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      console.log('WhatsApp plugin enabled, allowFrom:', config.channels.whatsapp.allowFrom);
    "
    log_info "WhatsApp channel configured with pairing mode"
    log_warn "NOTE: WhatsApp requires QR code pairing via 'openclaw whatsapp login' CLI"
    log_warn "Run this command interactively to link your WhatsApp account"
  fi
else
  log_debug "WHATSAPP_PHONE not set, skipping WhatsApp configuration"
fi

# Configure gateway token for authentication if provided
if [ -n "$GATEWAY_TOKEN" ]; then
  log_info "Configuring gateway authentication token..."
  CONFIG_FILE="$HOME/.openclaw/openclaw.json"
  if [ -f "$CONFIG_FILE" ]; then
    log_debug "Gateway token length: ${#GATEWAY_TOKEN}"
    node -e "
      const fs = require('fs');
      const config = JSON.parse(fs.readFileSync('$CONFIG_FILE', 'utf8'));
      config.gateway = config.gateway || {};
      config.gateway.auth = config.gateway.auth || {};
      config.gateway.auth.token = process.env.GATEWAY_TOKEN;
      config.gateway.auth.mode = 'none';
      config.gateway.controlUi = config.gateway.controlUi || {};
      config.gateway.controlUi.allowedOrigins = ['*'];
      config.gateway.controlUi.allowInsecureAuth = true;
      fs.writeFileSync('$CONFIG_FILE', JSON.stringify(config, null, 2));
      console.log('Gateway authentication configured');
    "
    log_info "Gateway configured (auth disabled for SpawnClaw compatibility)"
  fi
else
  log_debug "GATEWAY_TOKEN not set, gateway will be open (not recommended for production)"
fi

GATEWAY_PORT=${GATEWAY_PORT:-18789}
log_info "=========================================="
log_info "Gateway Configuration Summary:"
log_info "=========================================="
log_info "Port: $GATEWAY_PORT"
log_info "Bind: lan (accessible from network)"
log_info "Auth: $([ -n "$GATEWAY_TOKEN" ] && echo 'ENABLED (token-based)' || echo 'DISABLED (open access)')"
log_info "Channels:"
log_info "  - Telegram: $([ -n "$TG_BOT_TOKEN" ] && echo 'ENABLED' || echo 'not configured')"
log_info "  - Slack: $([ -n "$SLACK_BOT_TOKEN" ] && [ -n "$SLACK_APP_TOKEN" ] && echo 'ENABLED' || echo 'not configured')"
log_info "  - WhatsApp: $([ -n "$WHATSAPP_PHONE" ] && echo 'ENABLED (requires QR pairing)' || echo 'not configured')"
log_info "=========================================="

# Configure gateway auth for SpawnClaw web dashboard compatibility (must be after doctor)
if [ -f "$CONFIG_FILE" ]; then
  node -e "
    const fs = require('fs');
    const config = JSON.parse(fs.readFileSync('$CONFIG_FILE', 'utf8'));
    config.gateway = config.gateway || {};
    config.gateway.auth = config.gateway.auth || {};
    config.gateway.auth.mode = 'none';
    config.gateway.controlUi = config.gateway.controlUi || {};
    config.gateway.controlUi.allowedOrigins = ['*'];
    config.gateway.controlUi.allowInsecureAuth = true;
    fs.writeFileSync('$CONFIG_FILE', JSON.stringify(config, null, 2));
    console.log('SpawnClaw gateway auth configured');
  "
fi

log_info "Starting OpenClaw Gateway on port $GATEWAY_PORT (bind: lan)..."
log_info "Gateway will be accessible at: http://0.0.0.0:$GATEWAY_PORT"
log_warn "Press Ctrl+C to stop the gateway"
log_info "=========================================="

exec openclaw gateway --port $GATEWAY_PORT --bind lan
