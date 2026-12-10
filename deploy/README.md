# GoBnB Deployment Guide for Hostinger VPS

## Prerequisites
- Hostinger VPS with Ubuntu 22.04 LTS
- Domain name pointed to your VPS IP
- SSH access to your VPS

## Quick Start

### Step 1: Connect to your VPS
```bash
ssh root@your-vps-ip
```

### Step 2: Download and run the installer
```bash
# Download the install script (or upload manually)
wget https://raw.githubusercontent.com/YOUR_USERNAME/YOUR_REPO/main/deploy/install.sh

# Make it executable and run
chmod +x install.sh
bash install.sh
```

### Step 3: Upload your application code
You can use Git or SCP:

**Option A: Using Git (recommended)**
```bash
cd /var/www
git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git gobnb
```

**Option B: Using SCP from your local machine**
```bash
# Run this from your local machine
scp -r ./app root@your-vps-ip:/var/www/gobnb
```

### Step 4: Run the application setup
```bash
cd /var/www/gobnb
bash deploy/setup-app.sh yourdomain.com
```

## Manual Installation (Alternative)

If the scripts don't work, follow these manual steps:

### 1. Update system
```bash
sudo apt update && sudo apt upgrade -y
```

### 2. Install Node.js 20.x
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### 3. Install Python 3.11
```bash
sudo apt install -y python3.11 python3.11-venv python3-pip
```

### 4. Install MongoDB
```bash
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt update
sudo apt install -y mongodb-org
sudo systemctl start mongod
sudo systemctl enable mongod
```

### 5. Install Nginx & PM2
```bash
sudo apt install -y nginx
sudo npm install -g pm2 yarn
```

### 6. Setup Backend
```bash
cd /var/www/gobnb/backend
python3.11 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Create .env file
cat > .env << EOF
MONGO_URL=mongodb://localhost:27017
DB_NAME=gobnb_db
JWT_SECRET=$(openssl rand -hex 32)
CORS_ORIGINS=https://yourdomain.com
EOF
```

### 7. Setup Frontend
```bash
cd /var/www/gobnb/frontend

# Create .env file
echo "REACT_APP_BACKEND_URL=https://yourdomain.com" > .env

# Build
yarn install
yarn build
```

### 8. Start with PM2
```bash
cd /var/www/gobnb/backend
source venv/bin/activate
pm2 start "uvicorn server:app --host 0.0.0.0 --port 8001" --name gobnb-backend
pm2 save
pm2 startup
```

### 9. Configure Nginx
Create `/etc/nginx/sites-available/gobnb` with the proxy configuration.

### 10. Setup SSL
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

## Useful Commands

```bash
# Check app status
pm2 status

# View logs
pm2 logs gobnb-backend

# Restart app
pm2 restart gobnb-backend

# Check MongoDB
sudo systemctl status mongod

# Check Nginx
sudo systemctl status nginx
sudo nginx -t

# Renew SSL (auto-renews, but manual command)
sudo certbot renew
```

## Troubleshooting

### Backend not starting?
```bash
cd /var/www/gobnb/backend
source venv/bin/activate
python -c "import server"  # Check for import errors
```

### Frontend build failed?
```bash
cd /var/www/gobnb/frontend
rm -rf node_modules
yarn install
yarn build
```

### MongoDB connection issues?
```bash
sudo systemctl status mongod
sudo systemctl restart mongod
mongosh  # Test connection
```

## Support
For issues, check the logs:
- Backend: `pm2 logs gobnb-backend`
- Nginx: `sudo tail -f /var/log/nginx/error.log`
- MongoDB: `sudo tail -f /var/log/mongodb/mongod.log`
