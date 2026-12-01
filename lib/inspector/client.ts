import { isApiErrorBody, NETWORK_ERROR } from "@/lib/chat/errors";
import type {
  CallRequest,
  CallResult,
  InspectorCatalog,
  InspectorServer,
  KeyValue,
  OpenSessionResponse,
  RestoredSession,
  TransportKind,
} from "@/lib/inspector/types";

export async function openInspectorSession(
  server: InspectorServer,
  signal: AbortSignal,
): Promise<OpenSessionResponse> {
  const response = await fetch("/api/inspector/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sessionBody(server)),
    signal,
  });
  const body = await readBody(response);
  if (!isOpenSession(body)) {
    throw new Error("MCP 서버 요청에 실패했습니다.");
  }
  return body;
}

export async function listInspectorSessions(signal: AbortSignal): Promise<RestoredSession[]> {
  const response = await fetch("/api/inspector/sessions", { signal, cache: "no-store" });
  const body = await readBody(response);
  if (!isRecord(body) || !Array.isArray(body.sessions)) {
    throw new Error("MCP 서버 요청에 실패했습니다.");
  }
  return body.sessions.filter(isRestoredSession);
}

export function sessionToServer(session: RestoredSession): InspectorServer {
  const identity = [session.server.name, session.server.version].filter(Boolean).join(" ");
  return {
    id: session.id,
    name: session.name || "새 서버",
    transport: session.transport,
    command: session.command,
    argsText: session.args.join("\n"),
    cwd: session.cwd,
    env: toPairs(session.env),
    url: session.url,
    headers: toPairs(session.headers),
    status: "connected",
    statusMessage: identity || session.name || "새 서버",
  };
}

export async function closeInspectorSession(id: string): Promise<void> {
  await fetch(`/api/inspector/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(
    () => undefined,
  );
}

export async function callInspector(
  id: string,
  request: CallRequest,
  signal: AbortSignal,
): Promise<CallResult> {
  const response = await fetch(`/api/inspector/sessions/${encodeURIComponent(id)}/call`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  const body = await readBody(response);
  if (!isCallResult(body)) throw new Error("MCP 서버 요청에 실패했습니다.");
  return body;
}

function sessionBody(server: InspectorServer) {
  if (server.transport === "stdio") {
    const cwd = server.cwd.trim();
    return {
      id: server.id,
      name: server.name.trim(),
      transport: "stdio" as const,
      command: server.command.trim(),
      args: splitArgs(server.argsText),
      cwd: cwd || undefined,
      env: pairs(server.env),
    };
  }
  return {
    id: server.id,
    name: server.name.trim(),
    transport: "streamable-http" as const,
    url: server.url.trim(),
    headers: pairs(server.headers),
  };
}

function pairs(entries: { key: string; value: string }[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const entry of entries) {
    const key = entry.key.trim();
    if (key) record[key] = entry.value;
  }
  return record;
}

function splitArgs(argsText: string): string[] {
  return argsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    const error = new Error("aborted");
    error.name = "AbortError";
    throw error;
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error(NETWORK_ERROR.message);
  }
  if (!response.ok) {
    if (isApiErrorBody(body)) throw new Error(body.message);
    throw new Error(NETWORK_ERROR.message);
  }
  return body;
}

function toPairs(record: Record<string, string>): KeyValue[] {
  return Object.entries(record).map(([key, value], index) => ({
    id: `${key}-${index}`,
    key,
    value,
  }));
}

function isRestoredSession(value: unknown): value is RestoredSession {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.name !== "string") return false;
  if (!isTransport(value.transport) || !isStringArray(value.args)) return false;
  if (!isStringRecord(value.env) || !isStringRecord(value.headers)) return false;
  if (typeof value.command !== "string" || typeof value.cwd !== "string" || typeof value.url !== "string") {
    return false;
  }
  return isRecord(value.server) && isCatalog(value.catalog);
}

function isTransport(value: unknown): value is TransportKind {
  return value === "stdio" || value === "streamable-http";
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === "string");
}

function isOpenSession(value: unknown): value is OpenSessionResponse {
  if (!isRecord(value) || typeof value.sessionId !== "string" || !isRecord(value.server)) return false;
  return isCatalog(value.catalog);
}

function isCatalog(value: unknown): value is InspectorCatalog {
  return isRecord(value) && Array.isArray(value.tools) && Array.isArray(value.resources) && Array.isArray(value.prompts);
}

function isCallResult(value: unknown): value is CallResult {
  return isRecord(value) && typeof value.isError === "boolean" && Array.isArray(value.parts) && Array.isArray(value.messages);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
