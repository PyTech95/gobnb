#!/bin/bash

# GoBnB Application Setup Script
# Run this after uploading your code

set -e

echo "========================================"
echo "   GoBnB Application Setup"
echo "========================================"

APP_DIR=$(pwd)
DOMAIN="${1:-your-domain.com}"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

if [ "$DOMAIN" == "your-domain.com" ]; then
    echo -e "${RED}Please provide your domain as argument:${NC}"
    echo "Usage: bash setup-app.sh yourdomain.com"
    exit 1
fi

echo -e "${YELLOW}Setting up for domain: $DOMAIN${NC}"

# Generate JWT Secret
JWT_SECRET=$(openssl rand -hex 32)

echo -e "${YELLOW}[1/6] Setting up Backend...${NC}"
cd $APP_DIR/backend

# Create Python virtual environment
python3.11 -m venv venv
source venv/bin/activate

# Install Python dependencies
pip install --upgrade pip
pip install -r requirements.txt

# Create backend .env file
cat > .env << EOF
MONGO_URL=mongodb://localhost:27017
DB_NAME=gobnb_db
JWT_SECRET=$JWT_SECRET
CORS_ORIGINS=https://$DOMAIN,http://$DOMAIN
EOF

deactivate

echo -e "${YELLOW}[2/6] Setting up Frontend...${NC}"
cd $APP_DIR/frontend

# Create frontend .env file
cat > .env << EOF
REACT_APP_BACKEND_URL=https://$DOMAIN
EOF

# Install dependencies and build
yarn install
yarn build

echo -e "${YELLOW}[3/6] Creating PM2 ecosystem file...${NC}"
cd $APP_DIR

cat > ecosystem.config.js << EOF
module.exports = {
  apps: [
    {
      name: 'gobnb-backend',
      cwd: '$APP_DIR/backend',
      script: 'venv/bin/uvicorn',
      args: 'server:app --host 0.0.0.0 --port 8001',
      env: {
        NODE_ENV: 'production'
      },
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G'
    }
  ]
};
EOF

echo -e "${YELLOW}[4/6] Configuring Nginx...${NC}"

sudo tee /etc/nginx/sites-available/gobnb << EOF
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;

    # Frontend - serve React build
    location / {
        root $APP_DIR/frontend/build;
        index index.html;
        try_files \$uri \$uri/ /index.html;
    }

    # Backend API proxy
    location /api {
        proxy_pass http://127.0.0.1:8001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 86400;
    }

    # Static files caching
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        root $APP_DIR/frontend/build;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/gobnb /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

echo -e "${YELLOW}[5/6] Starting application with PM2...${NC}"
cd $APP_DIR
pm2 start ecosystem.config.js
pm2 save
pm2 startup | tail -1 | sudo bash

echo -e "${YELLOW}[6/6] Setting up SSL with Let's Encrypt...${NC}"
echo -e "${YELLOW}Make sure your domain DNS is pointing to this server!${NC}"
read -p "Press Enter to continue with SSL setup (or Ctrl+C to skip)..."
sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN --non-interactive --agree-tos -m admin@$DOMAIN

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}   Installation Complete! 🎉${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "Your GoBnB app is now live at: ${GREEN}https://$DOMAIN${NC}"
echo ""
echo -e "${YELLOW}Important Commands:${NC}"
echo "  pm2 status          - Check app status"
echo "  pm2 logs            - View logs"
echo "  pm2 restart all     - Restart app"
echo ""
echo -e "${YELLOW}Your JWT Secret (save this!):${NC}"
echo $JWT_SECRET
echo ""
echo -e "${YELLOW}Create Admin User:${NC}"
echo "Visit https://$DOMAIN/login and register with these details:"
echo "  Email: superadmin@gobnb.com"
echo "  Password: (your choice)"
echo "Then run this MongoDB command to make them super admin:"
echo "  mongosh gobnb_db --eval 'db.users.updateOne({email:\"superadmin@gobnb.com\"},{\$set:{role:\"super_admin\"}})'"
