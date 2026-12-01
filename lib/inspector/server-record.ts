import type { ConnectionStatus, InspectorServer, KeyValue, TransportKind } from "@/lib/inspector/types";
import { isRecord } from "@/lib/is-record";

const TRANSPORTS = new Set<TransportKind>(["stdio", "streamable-http"]);
const STATUSES = new Set<ConnectionStatus>(["disconnected", "connecting", "connected", "error"]);

export function parseStoredServers(value: unknown): InspectorServer[] | null {
  if (!Array.isArray(value)) return null;
  const servers: InspectorServer[] = [];
  for (const item of value) {
    const server = parseStoredServer(item);
    if (!server) return null;
    servers.push(server);
  }
  return servers;
}

function parseStoredServer(value: unknown): InspectorServer | null {
  if (!isRecord(value)) return null;
  if (!isShortId(value.id) || typeof value.name !== "string") return null;
  if (!isTransport(value.transport) || !isStatus(value.status)) return null;
  if (!isText(value.command) || !isText(value.argsText) || !isText(value.cwd)) return null;
  if (!isText(value.url) || !isText(value.statusMessage)) return null;
  const env = parsePairs(value.env);
  const headers = parsePairs(value.headers);
  if (!env || !headers) return null;
  return {
    id: value.id,
    name: value.name.slice(0, 80),
    transport: value.transport,
    command: value.command.slice(0, 4000),
    argsText: value.argsText.slice(0, 4000),
    cwd: value.cwd.slice(0, 4000),
    env,
    url: value.url.slice(0, 4000),
    headers,
    status: value.status,
    statusMessage: value.statusMessage.slice(0, 300),
  };
}

function parsePairs(value: unknown): KeyValue[] | null {
  if (!Array.isArray(value)) return null;
  const pairs: KeyValue[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isShortId(item.id)) return null;
    if (typeof item.key !== "string" || typeof item.value !== "string") return null;
    pairs.push({
      id: item.id,
      key: item.key.slice(0, 200),
      value: item.value.slice(0, 4000),
    });
    if (pairs.length >= 40) break;
  }
  return pairs;
}

function isShortId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 80;
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function isTransport(value: unknown): value is TransportKind {
  return typeof value === "string" && TRANSPORTS.has(value as TransportKind);
}

function isStatus(value: unknown): value is ConnectionStatus {
  return typeof value === "string" && STATUSES.has(value as ConnectionStatus);
}
