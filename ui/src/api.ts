import { createDockerDesktopClient } from "@docker/extension-api-client";
import type { Tunnel } from "./types";

const ddClient = createDockerDesktopClient();

const QUICK_TUNNEL_URL_RE =
  /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;

interface ClosableProcess {
  close(): void;
}

interface ManagedTunnel {
  info: Tunnel;
  process: ClosableProcess | null;
  output: string[];
}

/** Survives React remounts within the extension session. */
const tunnels = new Map<string, ManagedTunnel>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function hostHeaderFor(targetUrl: string): string {
  const url = new URL(targetUrl);
  if (url.port) {
    return `${url.hostname}:${url.port}`;
  }
  if (url.protocol === "https:") {
    return `${url.hostname}:443`;
  }
  return `${url.hostname}:80`;
}

function validateTargetUrl(raw: string): string {
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Target URL must use http or https");
  }
  return url.toString().replace(/\/$/, "");
}

function newId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function listTunnels(): Tunnel[] {
  return [...tunnels.values()]
    .map((t) => t.info)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createTunnel(input: {
  targetUrl: string;
  name?: string;
}): Tunnel {
  const host = ddClient.extension.host;
  if (!host?.cli) {
    throw new Error("Host CLI is not available in this extension");
  }

  const targetUrl = validateTargetUrl(input.targetUrl.trim());
  const id = newId();
  const name = (input.name?.trim() || `tunnel-${id}`).slice(0, 64);
  const httpHostHeader = hostHeaderFor(targetUrl);

  const info: Tunnel = {
    id,
    name,
    targetUrl,
    resolvedUrl: targetUrl,
    publicUrl: null,
    status: "starting",
    createdAt: new Date().toISOString(),
    error: null,
    pid: null,
  };

  const managed: ManagedTunnel = {
    info,
    process: null,
    output: [],
  };
  tunnels.set(id, managed);
  notify();

  const process = host.cli.exec(
    "cloudflared",
    [
      "tunnel",
      "--no-autoupdate",
      "--url",
      targetUrl,
      "--http-host-header",
      httpHostHeader,
    ],
    {
      stream: {
        splitOutputLines: true,
        onOutput(data) {
          const text = data.stdout ?? data.stderr ?? "";
          if (!text) return;
          managed.output.push(text);
          if (managed.output.length > 200) {
            managed.output.shift();
          }

          if (!info.publicUrl) {
            const match = text.match(QUICK_TUNNEL_URL_RE);
            if (match) {
              info.publicUrl = match[0];
              info.status = "running";
              notify();
            }
          }
        },
        onError(error) {
          info.status = "error";
          info.error =
            typeof error === "string"
              ? error
              : error?.message || JSON.stringify(error);
          managed.process = null;
          notify();
        },
        onClose(exitCode) {
          managed.process = null;
          info.pid = null;
          if (info.status === "stopping") {
            info.status = "stopped";
          } else if (info.status !== "stopped") {
            info.status = "error";
            info.error =
              info.error ||
              `cloudflared exited with code ${exitCode}`;
          }
          notify();
        },
      },
    },
  );

  managed.process = process;

  window.setTimeout(() => {
    if (info.status === "starting" && !info.publicUrl) {
      info.status = "error";
      info.error =
        "Timed out waiting for trycloudflare.com URL. Is the target reachable on the host?";
      try {
        process.close();
      } catch {
        /* ignore */
      }
      notify();
    }
  }, 45_000);

  return info;
}

export function stopTunnel(id: string): Tunnel | undefined {
  const managed = tunnels.get(id);
  if (!managed) return undefined;

  const { info, process } = managed;
  if (!process || info.status === "stopped") {
    info.status = "stopped";
    notify();
    return info;
  }

  info.status = "stopping";
  notify();
  try {
    process.close();
  } catch (err) {
    info.status = "error";
    info.error = err instanceof Error ? err.message : String(err);
    managed.process = null;
    notify();
  }
  return info;
}

export function removeTunnel(id: string): boolean {
  const managed = tunnels.get(id);
  if (!managed) return false;
  if (managed.process) {
    try {
      managed.info.status = "stopping";
      managed.process.close();
    } catch {
      /* ignore */
    }
  }
  tunnels.delete(id);
  notify();
  return true;
}

export const api = {
  listTunnels,
  createTunnel,
  stopTunnel,
  removeTunnel,
  subscribe,

  toastSuccess(message: string) {
    ddClient.desktopUI.toast.success(message);
  },

  toastError(message: string) {
    ddClient.desktopUI.toast.error(message);
  },

  async openExternal(url: string) {
    await ddClient.host.openExternal(url);
  },
};
