#!/usr/bin/env bash
# Complete VPS Setup Script for SpawnClaw
# Usage: sudo bash scripts/setup-vps.sh

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
API_PORT="6702"
EMAIL="admin@spawnclaw.com"

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}Error: Please run as root or with sudo${NC}"
    exit 1
fi

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  SpawnClaw VPS Complete Setup${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Get Server IP
SERVER_IP=$(curl -s -4 ifconfig.me)
echo -e "Server IP: ${GREEN}$SERVER_IP${NC}"
echo ""

# Step 1: Update System
echo -e "${YELLOW}[Step 1/10] Updating system packages...${NC}"
apt-get update -qq
apt-get upgrade -y -qq
echo -e "${GREEN}System updated ✓${NC}"

# Step 2: Install Required Packages
echo -e "${YELLOW}[Step 2/10] Installing required packages...${NC}"
apt-get install -y -qq git curl wget nginx certbot python3-certbot-nginx net-tools ufw fail2ban docker.io docker-compose nodejs npm
echo -e "${GREEN}Packages installed ✓${NC}"

# Step 3: Configure Firewall
echo -e "${YELLOW}[Step 3/10] Configuring firewall...${NC}"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw allow $API_PORT/tcp
ufw --force enable
echo -e "${GREEN}Firewall configured ✓${NC}"

# Step 4: Configure Fail2Ban
echo -e "${YELLOW}[Step 4/10] Configuring fail2ban...${NC}"
systemctl enable fail2ban
systemctl start fail2ban
echo -e "${GREEN}Fail2ban configured ✓${NC}"

# Step 5: Docker Setup
echo -e "${YELLOW}[Step 5/10] Setting up Docker...${NC}"
systemctl enable docker
systemctl start docker
usermod -aG docker $SUDO_USER 2>/dev/null || true
echo -e "${GREEN}Docker configured ✓${NC}"

# Step 6: Install PM2
echo -e "${YELLOW}[Step 6/10] Installing PM2...${NC}"
npm install -g pm2
echo -e "${GREEN}PM2 installed ✓${NC}"

echo ""
echo "========================================"
echo "  SSL / Domain Configuration"
echo "========================================"
echo ""

# Step 7: Ask about Domain Configuration
echo -e "${YELLOW}Do you want to configure a custom domain for the API?${NC}"
echo ""
echo "Options:"
echo "  [Y] Yes - Use a custom domain (e.g., api.spawnclaw.com)"
echo "  [N] No  - Use server IP directly (http://$SERVER_IP:$API_PORT)"
echo ""
read -p "Choice (Y/n): " -n 1 -r
USE_DOMAIN=${REPLY:-Y}
echo ""

if [[ $USE_DOMAIN =~ ^[Yy]$ ]]; then
    echo ""
    read -p "Enter your domain name (e.g., api.spawnclaw.com): " DOMAIN
    echo ""
    
    # Validate domain
    if [ -z "$DOMAIN" ]; then
        echo -e "${RED}Error: Domain name cannot be empty${NC}"
        exit 1
    fi
    
    echo -e "${YELLOW}Domain entered: $DOMAIN${NC}"
    echo ""
    
    # Check DNS
    echo -e "${YELLOW}Checking DNS configuration...${NC}"
    echo ""
    echo "IMPORTANT: Before continuing, ensure your DNS is configured:"
    echo "  - Type: A Record"
    echo "  - Name: $(echo $DOMAIN | cut -d. -f1)"
    echo "  - Value: $SERVER_IP"
    echo ""
    read -p "Have you configured the DNS A record for $DOMAIN? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}Skipping domain configuration. You can run this script again later.${NC}"
        USE_DOMAIN="N"
    else
        # Verify domain resolution
        DOMAIN_IP=$(dig +short $DOMAIN 2>/dev/null || nslookup $DOMAIN 2>/dev/null | grep -A1 "Name:" | grep "Address:" | awk '{print $2}' | head -1 || echo "")
        
        if [ -n "$DOMAIN_IP" ] && [ "$DOMAIN_IP" = "$SERVER_IP" ]; then
            echo -e "${GREEN}Domain $DOMAIN correctly points to this server ($SERVER_IP) ✓${NC}"
        else
            echo -e "${YELLOW}Warning: Domain verification failed or DNS not propagated yet.${NC}"
            echo "Domain IP: ${DOMAIN_IP:-Not found}"
            echo "Server IP: $SERVER_IP"
            read -p "Continue anyway? (y/N): " -n 1 -r
            echo ""
            if [[ ! $REPLY =~ ^[Yy]$ ]]; then
                USE_DOMAIN="N"
            fi
        fi
    fi
fi

# Step 8: Configure Nginx and SSL
echo ""
echo -e "${YELLOW}[Step 7/10] Configuring web server...${NC}"

NGINX_CONF="/etc/nginx/sites-available/spawnclaw-api"
NGINX_ENABLED="/etc/nginx/sites-enabled/spawnclaw-api"

if [[ $USE_DOMAIN =~ ^[Yy]$ ]]; then
    echo -e "Setting up Nginx with SSL for $DOMAIN..."
    
    # Create initial HTTP config
    cat > "$NGINX_CONF" << EOF
server {
    listen 80;
    server_name $DOMAIN;
    
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
        try_files \$uri =404;
    }
    
    location / {
        proxy_pass http://localhost:$API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
    
    mkdir -p /var/www/certbot
    ln -sf "$NGINX_CONF" "$NGINX_ENABLED"
    rm -f /etc/nginx/sites-enabled/default
    
    # Start nginx
    systemctl restart nginx
    
    # Obtain SSL Certificate
    echo -e "${YELLOW}Obtaining SSL certificate from Let's Encrypt...${NC}"
    
    if certbot certonly --webroot -w /var/www/certbot -d $DOMAIN --non-interactive --agree-tos --email $EMAIL; then
        echo -e "${GREEN}SSL certificate obtained successfully ✓${NC}"
        
        # Update config with SSL
        cat > "$NGINX_CONF" << EOF
server {
    listen 80;
    server_name $DOMAIN;
    
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
        try_files \$uri =404;
    }
    
    location / {
        return 301 https://\$server_name\$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name $DOMAIN;

    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    location / {
        proxy_pass http://localhost:$API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    location /ws {
        proxy_pass http://localhost:$API_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
        
        nginx -t && systemctl reload nginx
        
        # Setup auto-renewal
        if ! crontab -l 2>/dev/null | grep -q "certbot renew"; then
            (crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --deploy-hook 'systemctl reload nginx'") | crontab -
        fi
        
        API_URL="https://$DOMAIN"
        echo -e "${GREEN}Nginx configured with SSL for $DOMAIN ✓${NC}"
    else
        echo -e "${RED}SSL certificate failed. Continuing with HTTP only.${NC}"
        API_URL="http://$DOMAIN"
    fi
else
    echo -e "${YELLOW}Setting up without domain (direct IP access)...${NC}"
    echo ""
    echo -e "API will be accessible at: ${GREEN}http://$SERVER_IP:$API_PORT${NC}"
    API_URL="http://$SERVER_IP:$API_PORT"
fi

# Step 9: Create Environment File Template
echo ""
echo -e "${YELLOW}[Step 8/10] Creating environment configuration...${NC}"

cd "$REPO_ROOT"

# Create .env.example for VPS
cat > .env.vps << EOF
# SpawnClaw VPS Environment Configuration
# Generated on: $(date)

# Server Configuration
NODE_ENV=production
PORT=$API_PORT
SERVER_IP=$SERVER_IP

# API URL
NEXT_PUBLIC_API_URL=$API_URL

# Database (update these with your actual values)
DATABASE_URL=postgresql://user:password@localhost:5432/spawnclaw

# Security (generate strong secrets)
JWT_SECRET=your-jwt-secret-here
API_SECRET=your-api-secret-here

# Blockchain (update with your values)
RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_API_KEY

# External Services
SPAWN_AGENT_URL=$API_URL/agent

# Admin Configuration
ADMIN_WALLET_ADDRESS=your-admin-wallet-address
EOF

echo -e "${GREEN}Environment template created: .env.vps${NC}"
echo -e "${YELLOW}Please edit .env.vps with your actual configuration values${NC}"

# Step 10: Setup Complete
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  VPS Setup Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "Server IP: ${BLUE}$SERVER_IP${NC}"
echo -e "API URL: ${BLUE}$API_URL${NC}"
echo ""
echo "Next Steps:"
echo "  1. Edit ${YELLOW}.env.vps${NC} with your configuration"
echo "  2. Copy it to your apps: ${YELLOW}cp .env.vps apps/api/.env${NC}"
echo "  3. Start your API: ${YELLOW}cd apps/api && pm2 start ecosystem.config.js${NC}"
echo ""
echo "Useful Commands:"
echo "  - Check API: ${YELLOW}curl -I $API_URL${NC}"
echo "  - View logs: ${YELLOW}pm2 logs${NC}"
echo "  - Monitor: ${YELLOW}pm2 monit${NC}"
echo "  - Restart: ${YELLOW}pm2 restart all${NC}"
echo "  - Nginx reload: ${YELLOW}systemctl reload nginx${NC}"
echo ""
echo -e "${BLUE}Your VPS is ready!${NC}"
