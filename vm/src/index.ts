import fs from "node:fs";
import path from "node:path";
import express from "express";
import { TunnelManager } from "./tunnels.js";

function parseArgs(argv: string[]) {
  let socket = "/run/guest-services/backend.sock";
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--socket" && argv[i + 1]) {
      socket = argv[i + 1];
      i += 1;
    }
  }
  return { socket };
}

const { socket } = parseArgs(process.argv.slice(2));
const manager = new TunnelManager();
const app = express();

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "cloudflared-extension" });
});

app.get("/tunnels", (_req, res) => {
  res.json({ tunnels: manager.list() });
});

app.get("/tunnels/:id", (req, res) => {
  const tunnel = manager.get(req.params.id);
  if (!tunnel) {
    res.status(404).json({ error: "Tunnel not found" });
    return;
  }
  res.json({ tunnel });
});

app.get("/tunnels/:id/logs", (req, res) => {
  const tunnel = manager.get(req.params.id);
  if (!tunnel) {
    res.status(404).json({ error: "Tunnel not found" });
    return;
  }
  res.json({ logs: manager.logs(req.params.id) });
});

app.post("/tunnels", (req, res) => {
  const targetUrl = String(req.body?.targetUrl ?? "").trim();
  const name = req.body?.name ? String(req.body.name) : undefined;

  if (!targetUrl) {
    res.status(400).json({ error: "targetUrl is required" });
    return;
  }

  try {
    const tunnel = manager.create({ targetUrl, name });
    res.status(201).json({ tunnel });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create tunnel";
    res.status(400).json({ error: message });
  }
});

app.post("/tunnels/:id/stop", async (req, res) => {
  const tunnel = await manager.stop(req.params.id);
  if (!tunnel) {
    res.status(404).json({ error: "Tunnel not found" });
    return;
  }
  res.json({ tunnel });
});

app.delete("/tunnels/:id", async (req, res) => {
  const ok = await manager.remove(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Tunnel not found" });
    return;
  }
  res.status(204).end();
});

async function listen() {
  const dir = path.dirname(socket);
  fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(socket)) {
    fs.unlinkSync(socket);
  }

  await new Promise<void>((resolve, reject) => {
    const server = app.listen(socket, () => {
      try {
        fs.chmodSync(socket, 0o666);
      } catch {
        /* ignore on platforms that disallow chmod */
      }
      console.log(`cloudflared-extension listening on ${socket}`);
      resolve();
    });
    server.on("error", reject);
  });
}

listen().catch((err) => {
  console.error(err);
  process.exit(1);
});
