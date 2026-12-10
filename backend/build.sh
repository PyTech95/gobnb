#!/usr/bin/env bash
# Build script for Render: install Python packages and, for demo mode, a MongoDB server binary.
set -e
cd "$(dirname "$0")"
pip install -r requirements.txt
if [ ! -x .mongo/bin/mongod ]; then   # small; only used when MONGO_URL is empty
  . /etc/os-release
  case "${VERSION_ID}" in
    24.04) DIST=ubuntu2404 ;; 22.04) DIST=ubuntu2204 ;; 20.04) DIST=ubuntu2004 ;; 12) DIST=debian12 ;; 11) DIST=debian11 ;; *) DIST=ubuntu2204 ;;
  esac
  VER=7.0.15
  [ "$DIST" = ubuntu2404 ] && VER=8.0.4
  echo "Downloading MongoDB ${VER} for ${DIST}"
  curl -fsSL "https://fastdl.mongodb.org/linux/mongodb-linux-x86_64-${DIST}-${VER}.tgz" -o /tmp/mongo.tgz
  mkdir -p .mongo && tar -xzf /tmp/mongo.tgz -C .mongo --strip-components=1
  ./.mongo/bin/mongod --version | head -1
fi
