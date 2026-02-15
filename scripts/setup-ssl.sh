#!/usr/bin/env bash
# SSL Setup Script for SpawnClaw API Server
# Domain: server.spawnclaw.com
# Usage: sudo bash scripts/setup-ssl.sh

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
DOMAIN="server.spawnclaw.com"
EMAIL="admin@spawnclaw.com"  # Change this to your email
NGINX_CONF="/etc/nginx/sites-available/spawnclaw-api"

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}Error: Please run as root or with sudo${NC}"
    exit 1
fi

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  SpawnClaw SSL Setup Script${NC}"
echo -e "${BLUE}  Domain: $DOMAIN${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Step 1: Check DNS Configuration
echo -e "${YELLOW}[Step 1/6] Checking DNS Configuration...${NC}"
echo ""
echo "IMPORTANT: Before continuing, ensure your DNS is configured:"
echo "  - Type: A Record"
echo "  - Name: server"
echo "  - Value: $(curl -s ifconfig.me) (Your Server IP)"
echo ""
echo "Current server IP: $(curl -s ifconfig.me)"
echo ""
read -p "Have you configured the DNS A record for $DOMAIN? (y/N): " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${RED}Please configure DNS first, then re-run this script.${NC}"
    echo ""
    echo "DNS Configuration Guide:"
    echo "1. Login to your domain registrar (e.g., Cloudflare, GoDaddy, Namecheap)"
    echo "2. Add an A record:"
    echo "   - Host/Name: server"
    echo "   - Points to/Value: $(curl -s ifconfig.me)"
    echo "   - TTL: Auto or 300"
    echo "3. Wait 5-10 minutes for DNS propagation"
    echo "4. Verify with: nslookup $DOMAIN"
    exit 1
fi

# Step 2: Install Dependencies
echo -e "${YELLOW}[Step 2/6] Installing Certbot and dependencies...${NC}"
apt-get update
apt-get install -y certbot python3-certbot-nginx nginx

echo -e "${GREEN}Dependencies installed successfully!${NC}"

# Step 3: Verify domain resolution
echo -e "${YELLOW}[Step 3/6] Verifying domain resolution...${NC}"
if ! nslookup $DOMAIN > /dev/null 2>&1; then
    echo -e "${RED}Warning: $DOMAIN does not resolve to this server yet.${NC}"
    echo "This may cause SSL certificate issuance to fail."
    echo "Please verify DNS propagation and try again."
    read -p "Continue anyway? (y/N): " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
else
    DOMAIN_IP=$(nslookup $DOMAIN | grep -A1 "Name:" | grep "Address:" | awk '{print $2}' | head -1)
    SERVER_IP=$(curl -s ifconfig.me)
    if [ "$DOMAIN_IP" != "$SERVER_IP" ]; then
        echo -e "${RED}Warning: $DOMAIN resolves to $DOMAIN_IP but this server is $SERVER_IP${NC}"
        read -p "Continue anyway? (y/N): " -n 1 -r
        echo ""
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    else
        echo -e "${GREEN}Domain $DOMAIN correctly resolves to this server ($SERVER_IP)${NC}"
    fi
fi

# Step 4: Configure Nginx (if not already configured)
echo -e "${YELLOW}[Step 4/6] Configuring Nginx...${NC}"

# Check if nginx is installed
if ! command -v nginx &> /dev/null; then
    echo -e "${RED}Nginx is not installed. Installing...${NC}"
    apt-get install -y nginx
fi

# Create nginx configuration
if [ ! -f "$NGINX_CONF" ]; then
    cat > "$NGINX_CONF" << 'EOF'
server {
    listen 80;
    server_name server.spawnclaw.com;
    
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    
    location / {
        return 301 https://$server_name$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name server.spawnclaw.com;

    # SSL certificates will be added by certbot
    # ssl_certificate /etc/letsencrypt/live/server.spawnclaw.com/fullchain.pem;
    # ssl_certificate_key /etc/letsencrypt/live/server.spawnclaw.com/privkey.pem;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Proxy to your API (adjust port as needed)
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket support (if needed)
    location /ws {
        proxy_pass http://localhost:3000;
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
    
    # Enable the site
    ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/
    
    # Remove default site if exists
    rm -f /etc/nginx/sites-enabled/default
    
    # Test nginx configuration
    nginx -t
    
    # Restart nginx
    systemctl restart nginx
    
    echo -e "${GREEN}Nginx configured successfully!${NC}"
else
    echo -e "${YELLOW}Nginx configuration already exists. Skipping...${NC}"
fi

# Step 5: Obtain SSL Certificate
echo -e "${YELLOW}[Step 5/6] Obtaining SSL certificate from Let's Encrypt...${NC}"

# Create webroot for certbot
mkdir -p /var/www/certbot

# Obtain certificate
certbot certonly --nginx -d $DOMAIN --non-interactive --agree-tos --email $EMAIL

if [ $? -eq 0 ]; then
    echo -e "${GREEN}SSL certificate obtained successfully!${NC}"
else
    echo -e "${RED}Failed to obtain SSL certificate.${NC}"
    echo "Common issues:"
    echo "  1. DNS not propagated yet (wait 5-10 minutes)"
    echo "  2. Firewall blocking port 80"
    echo "  3. Domain not pointing to this server"
    exit 1
fi

# Step 6: Configure Auto-Renewal
echo -e "${YELLOW}[Step 6/6] Setting up auto-renewal...${NC}"

# Test renewal
certbot renew --dry-run

if [ $? -eq 0 ]; then
    echo -e "${GREEN}Auto-renewal test passed!${NC}"
else
    echo -e "${YELLOW}Auto-renewal test failed. Certbot may need manual configuration.${NC}"
fi

# Add cron job for auto-renewal if not exists
if ! crontab -l 2>/dev/null | grep -q "certbot renew"; then
    (crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --deploy-hook 'systemctl reload nginx'") | crontab -
    echo -e "${GREEN}Auto-renewal cron job added!${NC}"
else
    echo -e "${YELLOW}Auto-renewal cron job already exists.${NC}"
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  SSL Setup Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Domain: https://$DOMAIN"
echo "Certificate: /etc/letsencrypt/live/$DOMAIN/"
echo "Nginx Config: $NGINX_CONF"
echo ""
echo "Useful commands:"
echo "  - Check certificate: openssl s_client -connect $DOMAIN:443"
echo "  - Test renewal: certbot renew --dry-run"
echo "  - View logs: tail -f /var/log/letsencrypt/letsencrypt.log"
echo "  - Reload nginx: systemctl reload nginx"
echo ""
echo -e "${BLUE}Your API should now be accessible via HTTPS!${NC}"
