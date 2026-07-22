import type { Tunnel } from "./types";

/** Sample tunnels for marketplace screenshot (?demo=1). */
export const DEMO_TUNNELS: Tunnel[] = [
  {
    id: "demo01vite",
    name: "vite-dev",
    targetUrl: "http://localhost:5173",
    resolvedUrl: "http://localhost:5173",
    publicUrl: "https://quick-breeze-7x2k.trycloudflare.com",
    status: "running",
    createdAt: new Date(Date.now() - 12 * 60_000).toISOString(),
    error: null,
    pid: 18420,
  },
  {
    id: "demo02api",
    name: "api-server",
    targetUrl: "http://localhost:3000",
    resolvedUrl: "http://localhost:3000",
    publicUrl: "https://amber-lake-9m4p.trycloudflare.com",
    status: "running",
    createdAt: new Date(Date.now() - 45 * 60_000).toISOString(),
    error: null,
    pid: 19102,
  },
  {
    id: "demo03hook",
    name: "webhook-test",
    targetUrl: "http://localhost:8080",
    resolvedUrl: "http://localhost:8080",
    publicUrl: "https://silent-moon-2q8r.trycloudflare.com",
    status: "running",
    createdAt: new Date(Date.now() - 90 * 60_000).toISOString(),
    error: null,
    pid: 20311,
  },
  {
    id: "demo04old",
    name: "storybook",
    targetUrl: "http://localhost:6006",
    resolvedUrl: "http://localhost:6006",
    publicUrl: "https://winter-hill-1c3n.trycloudflare.com",
    status: "stopped",
    createdAt: new Date(Date.now() - 3 * 60 * 60_000).toISOString(),
    error: null,
    pid: null,
  },
];

export function isDemoMode(): boolean {
  try {
    return new URLSearchParams(window.location.search).has("demo");
  } catch {
    return false;
  }
}
