#!/bin/bash
#
# SpawnClaw VPS Setup Script
# Installs everything needed to run spawn-agent + Docker containers on Ubuntu 22.04/24.04
#
# Usage: curl -sL <raw-url> | bash
#    or: chmod +x setup-vps.sh && ./setup-vps.sh
#

set -e

echo "============================================"
echo "  SpawnClaw VPS Setup"
echo "============================================"
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then
  echo "Please run as root: sudo bash setup-vps.sh"
  exit 1
fi

# Detect OS
if [ ! -f /etc/os-release ]; then
  echo "ERROR: Cannot detect OS. This script supports Ubuntu 22.04/24.04 and Debian 12."
  exit 1
fi

. /etc/os-release
echo "Detected: $PRETTY_NAME"

if [[ "$ID" != "ubuntu" && "$ID" != "debian" ]]; then
  echo "WARNING: This script is tested on Ubuntu/Debian. Proceeding anyway..."
fi

# ============================================
# 1. System Updates
# ============================================
echo ""
echo "[1/7] Updating system packages..."
apt-get update -y
apt-get upgrade -y

# ============================================
# 2. Install Essential Packages
# ============================================
echo ""
echo "[2/7] Installing essential packages..."
apt-get install -y \
  curl \
  wget \
  git \
  build-essential \
  ca-certificates \
  gnupg \
  lsb-release \
  ufw \
  htop \
  unzip \
  software-properties-common

# ============================================
# 3. Install Docker
# ============================================
echo ""
echo "[3/7] Installing Docker..."

if command -v docker &> /dev/null; then
  echo "Docker already installed: $(docker --version)"
else
  # Add Docker's official GPG key
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/$ID/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc

  # Add Docker apt repository
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$ID \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
    tee /etc/apt/sources.list.d/docker.list > /dev/null

  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

  # Start and enable Docker
  systemctl start docker
  systemctl enable docker

  echo "Docker installed: $(docker --version)"
fi

# ============================================
# 4. Install Node.js 22 (via NodeSource)
# ============================================
echo ""
echo "[4/7] Installing Node.js 22..."

if command -v node &> /dev/null; then
  NODE_VER=$(node --version)
  echo "Node.js already installed: $NODE_VER"
  # Check if it's v22+
  NODE_MAJOR=$(echo "$NODE_VER" | sed 's/v//' | cut -d. -f1)
  if [ "$NODE_MAJOR" -lt 22 ]; then
    echo "WARNING: Node.js $NODE_VER is older than v22. Upgrading..."
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y nodejs
  fi
else
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "Node.js: $(node --version)"
echo "npm: $(npm --version)"

# Install pnpm (used by SpawnClaw monorepo)
echo "Installing pnpm..."
npm install -g pnpm@9
echo "pnpm: $(pnpm --version)"

# Install PM2 for process management
echo "Installing PM2..."
npm install -g pm2
echo "PM2: $(pm2 --version)"

# ============================================
# 5. Install PostgreSQL
# ============================================
echo ""
echo "[5/7] Installing PostgreSQL..."

if command -v psql &> /dev/null; then
  echo "PostgreSQL already installed: $(psql --version)"
else
  apt-get install -y postgresql postgresql-contrib

  # Start and enable PostgreSQL
  systemctl start postgresql
  systemctl enable postgresql

  echo "PostgreSQL installed: $(psql --version)"

  # Create spawnclaw database and user
  echo "Creating spawnclaw database..."
  sudo -u postgres psql -c "CREATE USER spawnclaw WITH PASSWORD 'spawnclaw_password';" 2>/dev/null || true
  sudo -u postgres psql -c "CREATE DATABASE spawnclaw OWNER spawnclaw;" 2>/dev/null || true
  sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE spawnclaw TO spawnclaw;" 2>/dev/null || true
  echo "Database 'spawnclaw' created (user: spawnclaw, password: spawnclaw_password)"
  echo ">>> IMPORTANT: Change the default password in production!"
fi

# ============================================
# 6. Configure Firewall
# ============================================
echo ""
echo "[6/7] Configuring firewall (UFW)..."

ufw --force reset
ufw default deny incoming
ufw default allow outgoing

# SSH
ufw allow 22/tcp

# API server (public)
ufw allow 6702/tcp

# Gateway port range (public - clients connect to OpenClaw gateways)
ufw allow 18790:18850/tcp

# Spawn Agent (INTERNAL ONLY - restrict to localhost or API server IP)
# By default we allow from localhost only. Update with your API server IP if separate.
ufw allow from 127.0.0.1 to any port 4000

# Frontend ports (if hosting on same server)
ufw allow 6700/tcp
ufw allow 6701/tcp

# PostgreSQL (localhost only)
ufw allow from 127.0.0.1 to any port 5432

ufw --force enable
echo "Firewall configured. Open ports:"
ufw status numbered

# ============================================
# 7. Create SpawnClaw directory structure
# ============================================
echo ""
echo "[7/7] Setting up SpawnClaw directory..."

SPAWNCLAW_DIR="/opt/spawnclaw"
mkdir -p $SPAWNCLAW_DIR

echo ""
echo "============================================"
echo "  Setup Complete!"
echo "============================================"
echo ""
echo "Installed:"
echo "  - Docker:     $(docker --version 2>/dev/null | cut -d' ' -f3 || echo 'N/A')"
echo "  - Node.js:    $(node --version)"
echo "  - pnpm:       $(pnpm --version)"
echo "  - PM2:        $(pm2 --version)"
echo "  - PostgreSQL:  $(psql --version 2>/dev/null | head -1 || echo 'N/A')"
echo ""
echo "Env files: Edit the two templates at REPO ROOT, then run copy-env at install time."
echo "  - spawnclaw-api.env       -> copied to apps/api/.env"
echo "  - spawnclaw-spawn-agent.env -> copied to spawn-agent/.env"
echo ""
echo "============================================"
echo "  Next Steps"
echo "============================================"
echo ""
echo "1. Clone the repo:"
echo "   cd /opt && git clone <your-repo-url> spawnclaw"
echo ""
echo "2. Put all required variables into the two env files at repo root, then copy to apps:"
echo "   cd /opt/spawnclaw"
echo "   nano spawnclaw-api.env        # PORT, DATABASE_URL, OPENROUTER_API_KEY, ADMIN_SECRET, etc."
echo "   nano spawnclaw-spawn-agent.env # SPAWNCLAW_SECRET, PUBLIC_HOST (this server's IP)"
echo "   bash scripts/copy-env.sh      # copies them to apps/api/.env and spawn-agent/.env"
echo ""
echo "   (SPAWN_AGENT_SECRET in spawnclaw-api.env must match SPAWNCLAW_SECRET in spawnclaw-spawn-agent.env)"
echo ""
echo "3. Install and build:"
echo "   cd /opt/spawnclaw && pnpm install"
echo "   cd /opt/spawnclaw/docker-runtime && docker build -t spawnclaw-runtime ."
echo ""
echo "4. Set up database tables:"
echo "   cd /opt/spawnclaw/apps/api && npx drizzle-kit push"
echo ""
echo "5. Install spawn-agent deps and start with PM2:"
echo "   cd /opt/spawnclaw/spawn-agent && npm install"
echo "   cd /opt/spawnclaw/spawn-agent && pm2 start index.js --name spawn-agent"
echo "   cd /opt/spawnclaw/apps/api && pm2 start index.js --name spawnclaw-api"
echo "   pm2 save && pm2 startup"
echo ""
echo "6. Verify:"
echo "   curl http://localhost:4000/health    # spawn-agent"
echo "   curl http://localhost:6702/health     # API"
echo "   From outside use http://YOUR_SERVER_IP:6702 (UFW allows 6702)."
echo ""
echo "Firewall: Spawn Agent (4000) is localhost-only; API (6702) is public."
echo ""
echo "============================================"
echo "  Multi-VPS Mode"
echo "============================================"
echo ""
echo "To use this VPS as a worker node in a multi-VPS setup:"
echo "  - Only start spawn-agent (not the API/database/frontend)"
echo "  - Open port 4000 for the API server IP:"
echo "    ufw allow from <API_SERVER_IP> to any port 4000"
echo "  - On the API server, add this VPS to DOCKER_PROVIDERS in .env"
echo "  - See steps.md 'Multi-VPS Setup' section for full details"
echo ""
