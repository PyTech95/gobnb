#!/usr/bin/env bash
# Start script for Render.
# If MONGO_URL is empty, runs a TEMPORARY MongoDB inside this container (demo mode):
# data is lost whenever the service restarts or sleeps. Set MONGO_URL (e.g. MongoDB Atlas)
# for real use.
set -e
cd "$(dirname "$0")"
if [ -z "${MONGO_URL}" ]; then
  echo "MONGO_URL not set -> starting temporary in-container MongoDB (data is NOT kept)"
  [ -x ./.mongo/bin/mongod ] || ./build.sh   # fetch the MongoDB binary if the build skipped it
  mkdir -p /tmp/mongo-data
  ./.mongo/bin/mongod --dbpath /tmp/mongo-data --bind_ip 127.0.0.1 --port 27017 \
    --wiredTigerCacheSizeGB 0.25 --nounixsocket --fork --logpath /tmp/mongod.log
  export MONGO_URL="mongodb://127.0.0.1:27017"
  python seed_samples.py || true          # demo listings, hosts and guests
  python demo_admin.py || true            # replace the public demo admin password
fi
exec uvicorn server:app --host 0.0.0.0 --port "${PORT:-8001}" --proxy-headers --forwarded-allow-ips '*'
