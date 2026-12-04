#!/bin/sh
# Builds the two sample pipeline packages, then loads them together in Node and in an Angular
# application running in Chromium. Each one bundles its own copy of xml-core.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

sh "$ROOT/integration_tests/build-fixtures.sh"

cd "$ROOT/integration_tests/test-node"
npm install --no-audit --no-fund
npm run test:ci

cd "$ROOT/integration_tests/test-angular"
npm install --no-audit --no-fund
npx playwright install chromium
npm run test:ci
