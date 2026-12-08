#!/usr/bin/env bash
# Build a SHA-tagged image here, load it on Cerberus, point compose at it, up.
# Schema apply is scripts/db-migrate.mjs (deploy/schema.sql) in the container entrypoint.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not usable in this session. New login, or: newgrp docker" >&2
  exit 1
fi

SHA=$(git rev-parse HEAD)
IMAGE="vocablab:${SHA}"
REMOTE="${CERBERUS_HOST:-cerberus}"
COMPOSE_DIR="/srv/cerberus/stacks/vocablab"

echo "Building ${IMAGE}"
docker build -t "$IMAGE" .

echo "Loading image onto ${REMOTE}"
docker save "$IMAGE" | ssh "$REMOTE" docker load

echo "Updating compose image and starting"
ssh "$REMOTE" bash -s <<EOF
set -euo pipefail
cd ${COMPOSE_DIR}
sed -i -E 's|^([[:space:]]*image:[[:space:]]*)vocablab:.*|\\1${IMAGE}|' docker-compose.yml
docker compose up -d
docker compose ps
EOF

echo "Verify https://vocablab.unifiedops.cloud (production restart is user-visible)."
