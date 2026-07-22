import { spawn, type ChildProcess } from "node:child_process";
import { nanoid } from "nanoid";

export type TunnelStatus = "starting" | "running" | "stopping" | "stopped" | "error";

export interface TunnelInfo {
  id: string;
  name: string;
  targetUrl: string;
  resolvedUrl: string;
  publicUrl: string | null;
  status: TunnelStatus;
  createdAt: string;
  error: string | null;
  pid: number | null;
}

interface ManagedTunnel {
  info: TunnelInfo;
  process: ChildProcess | null;
  output: string[];
}

const QUICK_TUNNEL_URL_RE =
  /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;

function resolveTargetUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Invalid target URL: ${raw}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Target URL must use http or https");
  }

  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    url.hostname = "host.docker.internal";
  }

  return url.toString().replace(/\/$/, "");
}

export class TunnelManager {
  private tunnels = new Map<string, ManagedTunnel>();

  list(): TunnelInfo[] {
    return [...this.tunnels.values()]
      .map((t) => t.info)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id: string): TunnelInfo | undefined {
    return this.tunnels.get(id)?.info;
  }

  create(input: { targetUrl: string; name?: string }): TunnelInfo {
    const resolvedUrl = resolveTargetUrl(input.targetUrl.trim());
    const id = nanoid(10);
    const name = (input.name?.trim() || `tunnel-${id}`).slice(0, 64);

    const info: TunnelInfo = {
      id,
      name,
      targetUrl: input.targetUrl.trim(),
      resolvedUrl,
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
    this.tunnels.set(id, managed);

    const child = spawn(
      "cloudflared",
      ["tunnel", "--no-autoupdate", "--url", resolvedUrl],
      {
        env: { ...process.env, NO_COLOR: "1" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    managed.process = child;
    info.pid = child.pid ?? null;

    const ingest = (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      managed.output.push(text);
      if (managed.output.length > 200) {
        managed.output.shift();
      }

      if (!info.publicUrl) {
        const match = text.match(QUICK_TUNNEL_URL_RE);
        if (match) {
          info.publicUrl = match[0];
          info.status = "running";
        }
      }
    };

    child.stdout?.on("data", ingest);
    child.stderr?.on("data", ingest);

    child.on("error", (err) => {
      info.status = "error";
      info.error = err.message;
      info.pid = null;
      managed.process = null;
    });

    child.on("close", (code) => {
      info.pid = null;
      managed.process = null;
      if (info.status === "stopping") {
        info.status = "stopped";
      } else if (info.status !== "stopped") {
        info.status = "error";
        info.error =
          info.error ||
          `cloudflared exited with code ${code ?? "unknown"}`;
      }
    });

    // Fail fast if URL never appears
    setTimeout(() => {
      if (info.status === "starting" && !info.publicUrl) {
        info.status = "error";
        info.error =
          "Timed out waiting for trycloudflare.com URL. Check target is reachable from the extension VM.";
        this.stop(id).catch(() => undefined);
      }
    }, 45_000);

    return info;
  }

  async stop(id: string): Promise<TunnelInfo | undefined> {
    const managed = this.tunnels.get(id);
    if (!managed) return undefined;

    const { info, process: child } = managed;
    if (!child || info.status === "stopped") {
      info.status = "stopped";
      info.pid = null;
      return info;
    }

    info.status = "stopping";

    await new Promise<void>((resolve) => {
      const done = () => resolve();
      child.once("close", done);

      try {
        child.kill("SIGTERM");
      } catch {
        done();
        return;
      }

      setTimeout(() => {
        if (managed.process) {
          try {
            managed.process.kill("SIGKILL");
          } catch {
            /* ignore */
          }
        }
        done();
      }, 5_000);
    });

    info.status = "stopped";
    info.pid = null;
    managed.process = null;
    return info;
  }

  async remove(id: string): Promise<boolean> {
    const managed = this.tunnels.get(id);
    if (!managed) return false;
    if (managed.process) {
      await this.stop(id);
    }
    this.tunnels.delete(id);
    return true;
  }

  logs(id: string): string[] {
    return this.tunnels.get(id)?.output ?? [];
  }
}
