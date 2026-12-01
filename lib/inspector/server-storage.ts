import { sessionToServer } from "@/lib/inspector/client";
import { parseStoredServers } from "@/lib/inspector/server-record";
import type { InspectorCatalog, InspectorServer, RestoredSession } from "@/lib/inspector/types";
import { isRecord } from "@/lib/is-record";

export async function loadStoredServers(signal: AbortSignal): Promise<InspectorServer[]> {
  const response = await fetch("/api/inspector/servers", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("load failed");
  const body: unknown = await response.json();
  if (!isRecord(body)) throw new Error("load failed");
  const servers = parseStoredServers(body.servers);
  if (!servers) throw new Error("load failed");
  return servers;
}

export async function saveStoredServers(servers: InspectorServer[]): Promise<void> {
  const response = await fetch("/api/inspector/servers", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ servers }),
  });
  if (!response.ok) throw new Error("save failed");
}

export function mergeServers(
  saved: InspectorServer[],
  live: RestoredSession[],
): { servers: InspectorServer[]; catalogs: Record<string, InspectorCatalog> } {
  const liveServers = live.map(sessionToServer);
  const liveById = new Map(liveServers.map((server) => [server.id, server]));
  const catalogs: Record<string, InspectorCatalog> = {};
  for (const session of live) catalogs[session.id] = session.catalog;

  const seen = new Set<string>();
  const servers: InspectorServer[] = [];
  for (const server of saved) {
    seen.add(server.id);
    const connected = liveById.get(server.id);
    if (connected) {
      servers.push(connected);
      continue;
    }
    const stale = server.status === "connected" || server.status === "connecting";
    servers.push(stale ? { ...server, status: "disconnected", statusMessage: "" } : server);
  }
  for (const server of liveServers) {
    if (!seen.has(server.id)) servers.push(server);
  }
  return { servers, catalogs };
}
