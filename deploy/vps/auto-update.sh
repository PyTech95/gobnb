#!/bin/sh
# Auto-deploy: every INTERVAL seconds, check the GitHub branch GIT_REF. When it has a new
# commit, download the compose file from that commit and rebuild/restart the app.
# Runs inside the "updater" container (docker:cli) with the Docker socket mounted.
set -u
REPO="${GIT_REPO:-https://github.com/PyTech95/gobnb.git}"
REF="${GIT_REF:-main}"
RAW="${RAW_BASE:-https://raw.githubusercontent.com/PyTech95/gobnb}"
FILE="${COMPOSE_PATH:-deploy/vps/docker-compose.hostinger.yml}"
PROJECT="${COMPOSE_PROJECT:-gobnb}"
INTERVAL="${INTERVAL:-90}"
command -v git >/dev/null || apk add --no-cache git >/dev/null
mkdir -p /state
echo "auto-update: watching $REPO ($REF) every ${INTERVAL}s"
while true; do
  # The branch to deploy can be changed by committing its name to deploy/vps/DEPLOY_BRANCH.
  NEXT=$(wget -qO- "$RAW/$REF/deploy/vps/DEPLOY_BRANCH" 2>/dev/null | tr -d ' \r\n')
  if [ -n "$NEXT" ] && [ "$NEXT" != "$REF" ]; then echo "auto-update: now following $NEXT"; REF="$NEXT"; fi
  SHA=$(git ls-remote "$REPO" "refs/heads/$REF" 2>/dev/null | cut -f1)
  LAST=$(cat /state/last_sha 2>/dev/null || true)
  # Deploy when the branch has a new commit, or when the website isn't running yet.
  RUNNING=$(docker ps -q --filter "label=com.docker.compose.project=$PROJECT" --filter "label=com.docker.compose.service=web")
  if [ -n "$SHA" ] && { [ "$SHA" != "$LAST" ] || [ -z "$RUNNING" ]; }; then
    echo "auto-update: new commit $SHA, deploying..."
    if wget -qO /state/compose.yml "$RAW/$SHA/$FILE" && \
       BUILD_REF="$SHA" docker compose -p "$PROJECT" -f /state/compose.yml up -d --build mongo api web; then
      echo "$SHA" > /state/last_sha; echo "auto-update: deployed $SHA"
      docker image prune -f >/dev/null 2>&1 || true
      # Restart with the newest version of this script if it changed.
      if wget -qO /tmp/u.new "$RAW/$SHA/deploy/vps/auto-update.sh" && ! cmp -s /tmp/u.new "$0"; then
        cp /tmp/u.new /tmp/u.sh; export GIT_REF="$REF"; exec sh /tmp/u.sh
      fi
    else
      echo "auto-update: deploy of $SHA FAILED, will retry"
    fi
  fi
  sleep "$INTERVAL"
done
