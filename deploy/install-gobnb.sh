#!/bin/bash

# GoBnB One-Click Installer v2.0
# Usage: bash install-gobnb.sh DOMAIN GITHUB_REPO EMAIL

set -e

DOMAIN=$1
GITHUB_REPO=$2
EMAIL=$3

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

clear
echo -e "${GREEN}"
echo "╔═══════════════════════════════════════════╗"
echo "║     GoBnB One-Click Installer v2.0        ║"
echo "║     For Hostinger VPS (Ubuntu 22.04)      ║"
echo "╚═══════════════════════════════════════════╝"
echo -e "${NC}"

if [ -z "$DOMAIN" ] || [ -z "$GITHUB_REPO" ] || [ -z "$EMAIL" ]; then
    echo -e "${RED}Usage: bash install-gobnb.sh DOMAIN GITHUB_REPO EMAIL${NC}"
    echo ""
    echo "Example:"
    echo "  bash install-gobnb.sh gobnb.com https://github.com/user/repo admin@gobnb.com"
    exit 1
fi

APP_DIR="/var/www/gobnb"
JWT_SECRET=$(openssl rand -hex 32)

echo ""
echo -e "${YELLOW}Domain: $DOMAIN${NC}"
echo -e "${YELLOW}Repo: $GITHUB_REPO${NC}"
echo -e "${YELLOW}Email: $EMAIL${NC}"
echo ""
echo -e "${YELLOW}Starting installation... This will take 10-15 minutes.${NC}"
echo ""

echo -e "${GREEN}[1/10] Updating system...${NC}"
sudo apt update && sudo apt upgrade -y

echo -e "${GREEN}[2/10] Installing Node.js 20...${NC}"
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

echo -e "${GREEN}[3/10] Installing Python 3.11...${NC}"
sudo apt install -y python3.11 python3.11-venv python3-pip

echo -e "${GREEN}[4/10] Installing MongoDB...${NC}"
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor 2>/dev/null || true
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt update
sudo apt install -y mongodb-org
sudo systemctl start mongod
sudo systemctl enable mongod

echo -e "${GREEN}[5/10] Installing Nginx, PM2, Yarn...${NC}"
sudo apt install -y nginx certbot python3-certbot-nginx git
sudo npm install -g pm2 yarn

echo -e "${GREEN}[6/10] Cloning your code...${NC}"
sudo rm -rf $APP_DIR
sudo mkdir -p /var/www
cd /var/www
sudo git clone $GITHUB_REPO gobnb
sudo chown -R $USER:$USER $APP_DIR

echo -e "${GREEN}[7/10] Setting up Backend...${NC}"
cd $APP_DIR/backend
python3.11 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

cat > .env << EOF
MONGO_URL=mongodb://localhost:27017
DB_NAME=gobnb_db
JWT_SECRET=$JWT_SECRET
CORS_ORIGINS=https://$DOMAIN,http://$DOMAIN
EOF
deactivate

echo -e "${GREEN}[8/10] Building Frontend...${NC}"
cd $APP_DIR/frontend
echo "REACT_APP_BACKEND_URL=https://$DOMAIN" > .env
yarn install
yarn build

echo -e "${GREEN}[9/10] Configuring Nginx & PM2...${NC}"
cd $APP_DIR/backend
source venv/bin/activate
pm2 delete gobnb-backend 2>/dev/null || true
pm2 start "uvicorn server:app --host 0.0.0.0 --port 8001" --name gobnb-backend
pm2 save
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u $USER --hp /home/$USER 2>/dev/null || true

sudo tee /etc/nginx/sites-available/gobnb > /dev/null << EOF
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;

    location / {
        root $APP_DIR/frontend/build;
        index index.html;
        try_files \$uri \$uri/ /index.html;
    }

    location /api {
        proxy_pass http://127.0.0.1:8001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 86400;
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/gobnb /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

echo -e "${GREEN}[10/10] Setting up SSL...${NC}"
sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN --non-interactive --agree-tos -m $EMAIL || echo -e "${YELLOW}SSL skipped - run 'sudo certbot --nginx' later${NC}"

clear
echo -e "${GREEN}"
echo "╔═══════════════════════════════════════════════════════════╗"
echo "║       🎉 GoBnB Installation Complete! 🎉                  ║"
echo "╚═══════════════════════════════════════════════════════════╝"
echo -e "${NC}"
echo ""
echo -e "🌐 Your website: ${GREEN}https://$DOMAIN${NC}"
echo ""
echo -e "${YELLOW}Create Super Admin:${NC}"
echo "1. Register at https://$DOMAIN/login with email: superadmin@gobnb.com"
echo "2. Run: mongosh gobnb_db --eval 'db.users.updateOne({email:\"superadmin@gobnb.com\"},{\$set:{role:\"super_admin\"}})'"
echo ""
echo -e "${YELLOW}Commands: pm2 status | pm2 logs | pm2 restart all${NC}"
echo -e "${GREEN}Done! 🏠${NC}"
