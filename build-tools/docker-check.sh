#!/bin/sh
# usage: docker-check.sh
# Runs typecheck and unit tests inside Docker (no local toolchain needed); falls back to running them locally.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    DOCKER_BUILDKIT=1 docker build -f "$ROOT/Dockerfile" --target check --progress=plain \
        --output type=cacheonly "$ROOT" && exit 0
    echo "docker checks failed" >&2
    exit 1
fi
echo "docker unavailable, checking locally" >&2
cd "$ROOT" && npm run typecheck && npm test
