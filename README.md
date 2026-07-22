# Cloudflared Tunnel Manager (Docker Desktop Extension)

Manage Cloudflare **temporary (TryCloudflare) tunnels** from Docker Desktop.

![Extension UI](assets/screenshot.png)

## Install

### From Docker Hub

```bash
docker extension install liqingge20000828/cloudflared-tunnel-manager:0.1.1
```

In Docker Desktop → **Settings → Extensions**, allow non-Marketplace extensions if prompted.

### From source

```bash
pnpm install
pnpm extension:build
pnpm extension:install
```

## Features

- Start quick tunnels against local HTTP(S) URLs
- `cloudflared` runs **on the host**, so `localhost` ports work (Vite, Next, APIs)
- Host header rewrite for Vite `allowedHosts`
- List / copy / open / stop / remove tunnels in the UI

## Develop

```bash
pnpm install
pnpm dev:ui
pnpm extension:dev-ui
```

Screenshot (demo data):

```bash
pnpm dev:ui
# other terminal
pnpm screenshot
```

## Publish

```bash
pnpm extension:publish
```

## Notes

- Quick tunnels are for development only (200 concurrent request limit, no SSE).
- Marketplace submission: [Docker Extensions submissions](https://github.com/docker/extensions-submissions/issues/new?assignees=&labels=&template=1_automatic_review.yaml&title=%5BSubmission%5D%3A+)
