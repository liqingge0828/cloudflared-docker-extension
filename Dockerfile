# syntax=docker/dockerfile:1

FROM alpine:3.21 AS host-bins
RUN apk add --no-cache curl ca-certificates
WORKDIR /bins
RUN mkdir -p windows linux darwin \
  && curl -fsSL -o windows/cloudflared.exe \
    https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe \
  && curl -fsSL -o linux/cloudflared \
    https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 \
  && curl -fsSL -o /tmp/cloudflared-darwin.tgz \
    https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-amd64.tgz \
  && tar -xzf /tmp/cloudflared-darwin.tgz -C darwin \
  && chmod +x linux/cloudflared darwin/cloudflared \
  && rm -f /tmp/cloudflared-darwin.tgz

FROM node:22-alpine AS ui-builder
RUN npm install -g pnpm@9.15.0
WORKDIR /app
COPY pnpm-workspace.yaml package.json ./
COPY ui/package.json ./ui/package.json
RUN pnpm install --filter @cloudflared-extension/ui... --frozen-lockfile=false
COPY ui/index.html ui/vite.config.ts ui/tsconfig.json ./ui/
COPY ui/src ./ui/src
RUN pnpm --filter @cloudflared-extension/ui build

FROM node:22-alpine AS vm-builder
RUN npm install -g pnpm@9.15.0
WORKDIR /app
COPY pnpm-workspace.yaml package.json ./
COPY vm/package.json ./vm/package.json
RUN pnpm install --filter @cloudflared-extension/vm... --frozen-lockfile=false
COPY vm/tsconfig.json ./vm/tsconfig.json
COPY vm/src ./vm/src
RUN pnpm --filter @cloudflared-extension/vm build

FROM node:22-alpine AS vm-runtime
WORKDIR /backend
COPY vm/package.json ./
RUN npm install --omit=dev
COPY --from=vm-builder /app/vm/dist ./dist

FROM node:22-alpine
LABEL org.opencontainers.image.title="Cloudflared Tunnel Manager" \
  org.opencontainers.image.description="Manage Cloudflare temporary (quick) tunnels from Docker Desktop" \
  org.opencontainers.image.vendor="liqingge0828" \
  com.docker.desktop.extension.api.version=">= 0.3.4" \
  com.docker.extension.screenshots="[{\"alt\": \"Managing multiple temporary Cloudflare tunnels\", \"url\": \"https://raw.githubusercontent.com/liqingge0828/cloudflared-docker-extension/main/assets/screenshot.png\"}]" \
  com.docker.desktop.extension.icon="https://raw.githubusercontent.com/liqingge0828/cloudflared-docker-extension/main/assets/extension-icon.svg" \
  com.docker.extension.detailed-description="<p>Create, list, and stop Cloudflare TryCloudflare temporary tunnels from Docker Desktop.</p><p><b>cloudflared</b> runs on the host, so <code>localhost</code> ports (Vite, Next.js, APIs) work without <code>--host</code>.</p><ul><li>Start a quick tunnel against any local HTTP(S) URL</li><li>Copy or open the public <code>*.trycloudflare.com</code> link</li><li>Stop or remove tunnels from the UI</li></ul>" \
  com.docker.extension.publisher-url="https://github.com/liqingge0828/cloudflared-docker-extension" \
  com.docker.extension.additional-urls="[{\"title\":\"Documentation\",\"url\":\"https://github.com/liqingge0828/cloudflared-docker-extension#readme\"},{\"title\":\"TryCloudflare\",\"url\":\"https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/\"}]" \
  com.docker.extension.categories="utility-tools,networking" \
  com.docker.extension.changelog="0.1.1: Run cloudflared on the host for localhost tunnels; marketplace screenshot"

RUN apk add --no-cache ca-certificates

COPY --from=host-bins /bins/windows /windows
COPY --from=host-bins /bins/linux /linux
COPY --from=host-bins /bins/darwin /darwin
COPY --from=vm-runtime /backend /backend
COPY --from=ui-builder /app/ui/dist /ui
COPY metadata.json .
COPY compose.yaml .
COPY assets ./assets

WORKDIR /backend
ENV NODE_ENV=production
CMD ["node", "dist/index.js", "--socket", "/run/guest-services/backend.sock"]
