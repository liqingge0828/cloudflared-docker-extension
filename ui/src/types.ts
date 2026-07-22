export type TunnelStatus =
  | "starting"
  | "running"
  | "stopping"
  | "stopped"
  | "error";

export interface Tunnel {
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
