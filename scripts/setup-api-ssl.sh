#!/usr/bin/env bash
# SSL and Reverse Proxy Setup for SpawnClaw API (Fixed Version)
# Usage: sudo bash scripts/setup-api-ssl.sh

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
DOMAIN="server.spawnclaw.com"
EMAIL="admin@spawnclaw.com"
API_PORT="6702"
NGINX_CONF="/etc/nginx/sites-available/spawnclaw-api"
NGINX_ENABLED="/etc/nginx/sites-enabled/spawnclaw-api"

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}Error: Please run as root or with sudo${NC}"
    exit 1
fi

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  SpawnClaw API SSL Setup${NC}"
echo -e "${BLUE}  Domain: $DOMAIN${NC}"
echo -e "${BLUE}  API Port: $API_PORT${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Step 1: Check if API is running
echo -e "${YELLOW}[Step 1/7] Checking if API is running on port $API_PORT...${NC}"
if ! command -v netstat &> /dev/null; then
    apt-get install -y net-tools -qq
fi

if ! netstat -tlnp | grep -q ":$API_PORT"; then
    echo -e "${YELLOW}Warning: No service detected on port $API_PORT${NC}"
    echo "Make sure your API is running before continuing."
    read -p "Continue anyway? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
else
    echo -e "${GREEN}API detected on port $API_PORT ✓${NC}"
fi

# Step 2: Install dependencies
echo -e "${YELLOW}[Step 2/7] Installing dependencies...${NC}"
apt-get update -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx net-tools ufw

echo -e "${GREEN}Dependencies installed ✓${NC}"

# Step 3: Open firewall ports
echo -e "${YELLOW}[Step 3/7] Configuring firewall...${NC}"
ufw allow 'Nginx Full' 2>/dev/null || true
ufw allow OpenSSH 2>/dev/null || true
ufw --force enable 2>/dev/null || true
echo -e "${GREEN}Firewall configured ✓${NC}"

# Step 4: Create initial config with certbot webroot support
echo -e "${YELLOW}[Step 4/7] Creating initial Nginx configuration...${NC}"
cat > "$NGINX_CONF" << 'EOF'
server {
    listen 80;
    server_name server.spawnclaw.com;
    
    # Certbot webroot for ACME challenges
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
        try_files $uri =404;
    }
    
    # Proxy to API
    location / {
        proxy_pass http://localhost:6702;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

# Create certbot webroot directory
mkdir -p /var/www/certbot

# Enable the site
ln -sf "$NGINX_CONF" "$NGINX_ENABLED"

# Remove default site if exists
rm -f /etc/nginx/sites-enabled/default

# Test and reload nginx
echo -e "${YELLOW}Testing Nginx configuration...${NC}"
nginx -t

systemctl reload nginx
echo -e "${GREEN}Nginx configured for HTTP ✓${NC}"

# Step 5: Check domain resolution
echo -e "${YELLOW}[Step 5/7] Verifying domain $DOMAIN...${NC}"
DOMAIN_IP=$(dig +short $DOMAIN 2>/dev/null || nslookup $DOMAIN 2>/dev/null | grep -A1 "Name:" | grep "Address:" | awk '{print $2}' | head -1 || echo "")
SERVER_IP=$(curl -s -4 ifconfig.me)

if [ -z "$DOMAIN_IP" ]; then
    echo -e "${RED}Error: $DOMAIN does not resolve to any IP address${NC}"
    echo "Please configure your DNS first."
    exit 1
fi

echo "Domain IP: $DOMAIN_IP"
echo "Server IP: $SERVER_IP"

if [ "$DOMAIN_IP" != "$SERVER_IP" ]; then
    echo -e "${YELLOW}Warning: Domain resolves to $DOMAIN_IP but server is $SERVER_IP${NC}"
    read -p "Continue? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
else
    echo -e "${GREEN}Domain correctly points to this server ✓${NC}"
fi

# Step 6: Obtain SSL Certificate using webroot
echo -e "${YELLOW}[Step 6/7] Obtaining SSL certificate from Let's Encrypt...${NC}"

# Use webroot method (doesn't require stopping nginx)
certbot certonly --webroot -w /var/www/certbot -d $DOMAIN --non-interactive --agree-tos --email $EMAIL

if [ $? -eq 0 ]; then
    echo -e "${GREEN}SSL certificate obtained successfully ✓${NC}"
else
    echo -e "${RED}Failed to obtain SSL certificate${NC}"
    echo ""
    echo "Common issues:"
    echo "  1. Firewall blocking port 80"
    echo "  2. Domain not pointing to this server"
    echo "  3. DNS not propagated yet"
    echo ""
    echo "Trying to diagnose..."
    echo ""
    echo "Checking if port 80 is open:"
    nc -zv $DOMAIN 80 || echo "Port 80 is not reachable"
    echo ""
    echo "Checking Nginx status:"
    systemctl status nginx --no-pager
    exit 1
fi

# Step 7: Update Nginx config with SSL
echo -e "${YELLOW}[Step 7/7] Updating Nginx configuration for HTTPS...${NC}"
cat > "$NGINX_CONF" << 'EOF'
server {
    listen 80;
    server_name server.spawnclaw.com;
    
    # Certbot webroot for renewals
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
        try_files $uri =404;
    }
    
    # Redirect HTTP to HTTPS
    location / {
        return 301 https://$server_name$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name server.spawnclaw.com;

    # SSL certificates
    ssl_certificate /etc/letsencrypt/live/server.spawnclaw.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/server.spawnclaw.com/privkey.pem;
    
    # SSL settings
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    ssl_session_timeout 1d;
    ssl_session_cache shared:SSL:50m;
    ssl_stapling on;
    ssl_stapling_verify on;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Proxy to API
    location / {
        proxy_pass http://localhost:6702;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # WebSocket support
    location /ws {
        proxy_pass http://localhost:6702;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

nginx -t
systemctl reload nginx

echo -e "${GREEN}Nginx configured for HTTPS ✓${NC}"

# Setup auto-renewal
echo -e "${YELLOW}Setting up auto-renewal...${NC}"

# Add cron job if not exists
if ! crontab -l 2>/dev/null | grep -q "certbot renew"; then
    (crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --deploy-hook 'systemctl reload nginx'") | crontab -
    echo -e "${GREEN}Auto-renewal cron job added ✓${NC}"
else
    echo -e "${YELLOW}Auto-renewal already configured${NC}"
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Setup Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "API URL: ${BLUE}https://$DOMAIN${NC}"
echo -e "HTTP → HTTPS redirect: ${GREEN}Enabled${NC}"
echo -e "WebSocket support: ${GREEN}Enabled${NC}"
echo ""
echo "Test commands:"
echo "  curl -I https://$DOMAIN"
echo "  curl -I http://$DOMAIN (should redirect)"
echo ""
echo -e "${BLUE}Your API is now accessible via HTTPS!${NC}"
