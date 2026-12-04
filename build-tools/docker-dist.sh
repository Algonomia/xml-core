#!/bin/sh
# usage: docker-dist.sh browser|node|test-helpers|all
# Builds dist/<target> and dist/types (all: every target) inside Docker (no local toolchain needed);
# falls back to a local build.
case "$1" in browser|node|test-helpers|all) ;; *) echo "usage: docker-dist.sh browser|node|test-helpers|all" >&2; exit 2 ;; esac
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
case "$1" in
    all) rm -rf "$ROOT/dist/browser" "$ROOT/dist/node" "$ROOT/dist/test-helpers" "$ROOT/dist/types" ;;
    *) rm -rf "$ROOT/dist/$1" "$ROOT/dist/types" ;;
esac
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    DOCKER_BUILDKIT=1 docker build -f "$ROOT/Dockerfile" --target "dist-$1" \
        --output type=local,dest="$ROOT/dist" "$ROOT" && exit 0
    echo "docker build failed, building locally" >&2
else
    echo "docker unavailable, building locally" >&2
fi
set -e
cd "$ROOT"
[ -d node_modules ] || npm ci --no-audit --no-fund
npm run build:assets
npm run build:types
case "$1" in
    all) npm run build:_browser && npm run build:_node && npm run build:_test-helpers ;;
    *) npm run "build:_$1" ;;
esac
