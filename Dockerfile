# syntax=docker/dockerfile:1
# Runs xml-core's checks and builds its dist without a local toolchain.
# Build context: the repository root.
#   docker build --target check --output type=cacheonly .                   typecheck, unit tests
#   docker build --target dist-browser --output type=local,dest=dist .      dist/browser and dist/types
#   docker build --target dist-node --output type=local,dest=dist .         dist/node and dist/types
#   docker build --target dist-test-helpers --output type=local,dest=dist . dist/test-helpers and dist/types
#   docker build --target dist-all --output type=local,dest=dist .          all of them
# build-tools/docker-check.sh and build-tools/docker-dist.sh wrap them.
#
# Layers go from least to most often changed, and each one copies only what its step reads, so an
# edit reruns only the steps that depend on it. Independent steps are separate stages: BuildKit runs
# them in parallel and caches each one on its own inputs.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund --prefer-offline

# The stylesheets are generated, not committed: compile them before anything imports them.
FROM deps AS assets
COPY build-tools/cli.mjs build-tools/
COPY build-tools/compile/ build-tools/compile/
COPY build-tools/format/ build-tools/format/
COPY --parents src/**/*.xsl ./
RUN npm run build:assets

FROM assets AS sources
COPY tsconfig.json ./
COPY types/ types/
COPY saxonjs-dual/ saxonjs-dual/
COPY testing/ testing/
COPY src/ src/

# ---- checks ----

FROM sources AS typecheck
RUN npm run typecheck && touch /passed

FROM sources AS test
COPY vitest.config.ts ./
COPY build-tools/ build-tools/
RUN npx vitest run && touch /passed

# Depends on every check, so building it runs them all.
FROM scratch AS check
COPY --from=typecheck /passed /typecheck
COPY --from=test /passed /test

# ---- dist ----

FROM sources AS build-types
COPY tsconfig.types.json ./
RUN npm run build:types

FROM sources AS bundler
COPY build-tools/bundle/ build-tools/bundle/
COPY build-tools/vendor/SaxonJS-3.0.0-beta2/ build-tools/vendor/SaxonJS-3.0.0-beta2/

FROM bundler AS build-browser
COPY webpack.browser.cjs ./
RUN npm run build:_browser

FROM bundler AS build-node
COPY webpack.node.cjs ./
RUN npm run build:_node

FROM bundler AS build-test-helpers
COPY webpack.test-helpers.cjs ./
RUN npm run build:_test-helpers

FROM scratch AS dist-browser
COPY --from=build-browser /app/dist/browser /browser
COPY --from=build-types /app/dist/types /types

FROM scratch AS dist-node
COPY --from=build-node /app/dist/node /node
COPY --from=build-types /app/dist/types /types

FROM scratch AS dist-test-helpers
COPY --from=build-test-helpers /app/dist/test-helpers /test-helpers
COPY --from=build-types /app/dist/types /types

FROM scratch AS dist-all
COPY --from=build-browser /app/dist/browser /browser
COPY --from=build-node /app/dist/node /node
COPY --from=build-test-helpers /app/dist/test-helpers /test-helpers
COPY --from=build-types /app/dist/types /types
