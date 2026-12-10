#!/bin/bash

# GoBnB Installation Script for Hostinger VPS
# Tested on Ubuntu 22.04 LTS

set -e

echo "========================================"
echo "   GoBnB Installation Script"
echo "   For Hostinger VPS (Ubuntu 22.04)"
echo "========================================"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration - UPDATE THESE VALUES
DOMAIN="your-domain.com"  # Change to your domain
APP_DIR="/var/www/gobnb"
MONGO_DB_NAME="gobnb_db"
JWT_SECRET=$(openssl rand -hex 32)

echo -e "${YELLOW}[1/8] Updating system packages...${NC}"
sudo apt update && sudo apt upgrade -y

echo -e "${YELLOW}[2/8] Installing Node.js 20.x...${NC}"
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

echo -e "${YELLOW}[3/8] Installing Python 3.11 and pip...${NC}"
sudo apt install -y python3.11 python3.11-venv python3-pip

echo -e "${YELLOW}[4/8] Installing MongoDB...${NC}"
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt update
sudo apt install -y mongodb-org
sudo systemctl start mongod
sudo systemctl enable mongod

echo -e "${YELLOW}[5/8] Installing Nginx and Certbot...${NC}"
sudo apt install -y nginx certbot python3-certbot-nginx

echo -e "${YELLOW}[6/8] Installing PM2 (Process Manager)...${NC}"
sudo npm install -g pm2 yarn

echo -e "${YELLOW}[7/8] Creating application directory...${NC}"
sudo mkdir -p $APP_DIR
sudo chown -R $USER:$USER $APP_DIR

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}   Base Installation Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${YELLOW}Next Steps:${NC}"
echo "1. Upload your code to $APP_DIR"
echo "2. Run: cd $APP_DIR && bash deploy/setup-app.sh"
echo ""
echo -e "${YELLOW}Your JWT Secret (save this!):${NC}"
echo $JWT_SECRET
