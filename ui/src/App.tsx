import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RefreshIcon from "@mui/icons-material/Refresh";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import { api } from "./api";
import { DEMO_TUNNELS, isDemoMode } from "./demoData";
import type { Tunnel, TunnelStatus } from "./types";

const STATUS_COLOR: Record<
  TunnelStatus,
  "default" | "success" | "warning" | "error" | "info"
> = {
  starting: "info",
  running: "success",
  stopping: "warning",
  stopped: "default",
  error: "error",
};

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function App() {
  const demo = isDemoMode();
  const [targetUrl, setTargetUrl] = useState("http://localhost:5173");
  const [name, setName] = useState("");
  const [tunnels, setTunnels] = useState<Tunnel[]>(() =>
    demo ? DEMO_TUNNELS : api.listTunnels(),
  );
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setTunnels(demo ? DEMO_TUNNELS : api.listTunnels());
    setLoading(false);
  }, [demo]);

  useEffect(() => {
    refresh();
    if (demo) return;
    return api.subscribe(refresh);
  }, [refresh, demo]);

  const onCreate = () => {
    setCreating(true);
    try {
      api.createTunnel({
        targetUrl,
        name: name.trim() || undefined,
      });
      setName("");
      api.toastSuccess("Tunnel starting on host…");
      refresh();
      setError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      api.toastError(message);
    } finally {
      setCreating(false);
    }
  };

  const onStop = (id: string) => {
    setBusyId(id);
    try {
      api.stopTunnel(id);
      api.toastSuccess("Tunnel stopped");
      refresh();
    } catch (err) {
      api.toastError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const onRemove = (id: string) => {
    setBusyId(id);
    try {
      api.removeTunnel(id);
      refresh();
    } catch (err) {
      api.toastError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const onCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      api.toastSuccess("Public URL copied");
    } catch {
      api.toastError("Failed to copy URL");
    }
  };

  return (
    <Box sx={{ p: 3, maxWidth: 1100, mx: "auto" }}>
      <Stack spacing={0.5} sx={{ mb: 3 }}>
        <Typography variant="h3">Cloudflared</Typography>
        <Typography color="text.secondary">
          Temporary TryCloudflare tunnels run <strong>on your host</strong>, so
          native <code>localhost</code> ports (Vite, Next, etc.) work directly.
        </Typography>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        alignItems={{ sm: "flex-start" }}
        sx={{ mb: 3 }}
      >
        <TextField
          label="Target URL"
          value={targetUrl}
          onChange={(e) => setTargetUrl(e.target.value)}
          fullWidth
          size="small"
          placeholder="http://localhost:5173"
          helperText="Example: http://localhost:5173 for Vite"
        />
        <TextField
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          size="small"
          sx={{ minWidth: 180 }}
          placeholder="optional"
        />
        <Button
          variant="contained"
          onClick={onCreate}
          disabled={creating || !targetUrl.trim()}
          sx={{ whiteSpace: "nowrap", height: 40, px: 2.5 }}
        >
          {creating ? "Starting…" : "Start tunnel"}
        </Button>
        <Tooltip title="Refresh">
          <IconButton onClick={refresh} aria-label="Refresh">
            <RefreshIcon />
          </IconButton>
        </Tooltip>
      </Stack>

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress />
        </Box>
      ) : tunnels.length === 0 ? (
        <Alert severity="info">
          No tunnels yet. Start one against{" "}
          <strong>http://localhost:5173</strong> (or any local HTTP port).
        </Alert>
      ) : (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Target</TableCell>
              <TableCell>Public URL</TableCell>
              <TableCell>Created</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {tunnels.map((tunnel) => {
              const busy = busyId === tunnel.id;
              const active =
                tunnel.status === "starting" ||
                tunnel.status === "running" ||
                tunnel.status === "stopping";

              return (
                <TableRow key={tunnel.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>
                      {tunnel.name}
                    </Typography>
                    {tunnel.error && (
                      <Typography variant="caption" color="error">
                        {tunnel.error}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={tunnel.status}
                      color={STATUS_COLOR[tunnel.status]}
                    />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
                      {tunnel.targetUrl}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ minWidth: 220 }}>
                    {tunnel.publicUrl ? (
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Link
                          component="button"
                          variant="body2"
                          onClick={() =>
                            void api.openExternal(tunnel.publicUrl!)
                          }
                          sx={{
                            textAlign: "left",
                            wordBreak: "break-all",
                          }}
                        >
                          {tunnel.publicUrl}
                        </Link>
                        <Tooltip title="Copy">
                          <IconButton
                            size="small"
                            onClick={() => void onCopy(tunnel.publicUrl!)}
                          >
                            <ContentCopyIcon fontSize="inherit" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Open">
                          <IconButton
                            size="small"
                            onClick={() =>
                              void api.openExternal(tunnel.publicUrl!)
                            }
                          >
                            <OpenInNewIcon fontSize="inherit" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        {tunnel.status === "starting" ? "Waiting…" : "—"}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption">
                      {formatTime(tunnel.createdAt)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Stack
                      direction="row"
                      spacing={0.5}
                      justifyContent="flex-end"
                    >
                      {active && (
                        <Tooltip title="Stop">
                          <span>
                            <IconButton
                              size="small"
                              color="warning"
                              disabled={busy}
                              onClick={() => onStop(tunnel.id)}
                            >
                              <StopCircleOutlinedIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                      <Tooltip title="Remove">
                        <span>
                          <IconButton
                            size="small"
                            color="error"
                            disabled={busy}
                            onClick={() => onRemove(tunnel.id)}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: "block", mt: 3 }}
      >
        Quick tunnels are for development only (200 concurrent request limit,
        no SSE). Host header is rewritten to your target so Vite host checks
        pass.
      </Typography>
    </Box>
  );
}
