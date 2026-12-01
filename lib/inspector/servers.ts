import type { ConnectionStatus, InspectorServer, TransportKind } from "@/lib/inspector/types";

export const INITIAL_SERVER: InspectorServer = {
  id: "server-draft",
  name: "새 서버",
  transport: "stdio",
  command: "",
  argsText: "",
  cwd: "",
  env: [],
  url: "",
  headers: [],
  status: "disconnected",
  statusMessage: "",
};

const CONNECTION_KEYS = new Set<keyof InspectorServer>([
  "transport",
  "command",
  "argsText",
  "cwd",
  "env",
  "url",
  "headers",
]);

export function createServer(name: string): InspectorServer {
  return {
    ...INITIAL_SERVER,
    id: crypto.randomUUID(),
    name,
    env: [],
    headers: [],
  };
}

export function transportLabel(transport: TransportKind): string {
  return transport === "stdio" ? "STDIO" : "Streamable HTTP";
}

export function statusLabel(status: ConnectionStatus): string {
  switch (status) {
    case "disconnected":
      return "연결 안 됨";
    case "connecting":
      return "연결 중";
    case "connected":
      return "연결됨";
    case "error":
      return "연결 실패";
  }
}

export function validateServer(server: InspectorServer): string | null {
  if (!server.name.trim()) return "서버 이름을 입력하세요.";
  if (server.transport === "stdio") {
    if (!server.command.trim()) return "STDIO 명령을 입력하세요.";
    return null;
  }
  const url = server.url.trim();
  if (!url) return "Streamable HTTP URL을 입력하세요.";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "URL은 http 또는 https여야 합니다.";
    }
  } catch {
    return "URL 형식이 올바르지 않습니다.";
  }
  return null;
}

export function patchTouchesConnection(patch: Partial<InspectorServer>): boolean {
  return (Object.keys(patch) as (keyof InspectorServer)[]).some((key) => CONNECTION_KEYS.has(key));
}

export function applyServerPatch(
  server: InspectorServer,
  patch: Partial<InspectorServer>,
): InspectorServer {
  const next = { ...server, ...patch };
  const resets = (Object.keys(patch) as (keyof InspectorServer)[]).some((key) =>
    CONNECTION_KEYS.has(key),
  );
  if (resets && patch.status === undefined && server.status !== "disconnected") {
    next.status = "disconnected";
    next.statusMessage = "";
  }
  return next;
}
