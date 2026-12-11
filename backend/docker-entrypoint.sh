#!/bin/sh
# Docker start for the GoBnB API (Hostinger VPS).
# Secrets that are not given as env vars are created once and kept in /data/secrets,
# so they survive restarts and redeploys. JWT_SECRET must never change after launch.
set -e
mkdir -p /data/secrets && chmod 700 /data/secrets
if [ -z "$JWT_SECRET" ]; then
  [ -s /data/secrets/jwt_secret ] || python -c "import secrets;print(secrets.token_urlsafe(48))" > /data/secrets/jwt_secret
  JWT_SECRET=$(cat /data/secrets/jwt_secret); export JWT_SECRET
fi
if [ -z "$ADMIN_PASSWORD" ]; then
  if [ ! -s /data/secrets/admin_password ]; then
    python -c "import secrets;print(secrets.token_urlsafe(12))" > /data/secrets/admin_password
    echo "=================================================================="
    echo " FIRST ADMIN LOGIN: ${ADMIN_EMAIL}  /  $(cat /data/secrets/admin_password)"
    echo " (only used on an empty database; change it after first login)"
    echo "=================================================================="
  fi
  ADMIN_PASSWORD=$(cat /data/secrets/admin_password); export ADMIN_PASSWORD
fi
exec uvicorn server:app --host 0.0.0.0 --port 8001 --proxy-headers --forwarded-allow-ips '*'
