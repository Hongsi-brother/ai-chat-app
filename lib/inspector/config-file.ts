import type { InspectorServer, KeyValue, TransportKind } from "@/lib/inspector/types";

export type ConfigParseResult =
  | { ok: true; servers: InspectorServer[] }
  | { ok: false; message: string };

type ServerEntry = {
  transport?: TransportKind;
  command?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
};

export function serializeServerConfig(servers: InspectorServer[]): string {
  const used = new Set<string>();
  const mcpServers: Record<string, ServerEntry> = {};
  for (const server of servers) {
    const name = uniqueName(server.name, used);
    mcpServers[name] = toEntry(server);
  }
  return `${JSON.stringify({ mcpServers }, null, 2)}\n`;
}

export function parseServerConfig(text: string): ConfigParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, message: "JSON 형식이 올바르지 않습니다." };
  }
  if (!isRecord(data) || !isRecord(data.mcpServers)) {
    return { ok: false, message: "mcpServers 객체가 있는 설정 파일이어야 합니다." };
  }
  const entries = Object.entries(data.mcpServers);
  if (entries.length === 0) {
    return { ok: false, message: "가져올 서버가 없습니다." };
  }
  const servers: InspectorServer[] = [];
  for (const [name, raw] of entries) {
    const parsed = parseEntry(name, raw);
    if (!parsed.ok) return parsed;
    servers.push(parsed.server);
  }
  return { ok: true, servers };
}

export const CONFIG_EXAMPLE = `{
  "mcpServers": {
    "filesystem": {
      "transport": "stdio",
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
    },
    "remote": {
      "transport": "streamable-http",
      "url": "http://127.0.0.1:3001/mcp",
      "headers": {}
    }
  }
}
`;

function splitArgs(argsText: string): string[] {
  return argsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function toEntry(server: InspectorServer): ServerEntry {
  if (server.transport === "stdio") {
    const entry: ServerEntry = {
      transport: "stdio",
      command: server.command.trim(),
      args: splitArgs(server.argsText),
    };
    const cwd = server.cwd.trim();
    const env = recordFromPairs(server.env);
    if (cwd) entry.cwd = cwd;
    if (env) entry.env = env;
    return entry;
  }
  const entry: ServerEntry = {
    transport: "streamable-http",
    url: server.url.trim(),
  };
  const headers = recordFromPairs(server.headers);
  if (headers) entry.headers = headers;
  return entry;
}

function parseEntry(
  name: string,
  raw: unknown,
): { ok: true; server: InspectorServer } | { ok: false; message: string } {
  if (!name.trim()) return { ok: false, message: "서버 이름이 비어 있습니다." };
  if (!isRecord(raw)) return { ok: false, message: `"${name}" 설정이 객체가 아닙니다.` };

  const transport = readTransport(raw);
  if (!transport.ok) return transport;

  const base: InspectorServer = {
    id: crypto.randomUUID(),
    name,
    transport: transport.transport,
    command: "",
    argsText: "",
    cwd: "",
    env: [],
    url: "",
    headers: [],
    status: "disconnected",
    statusMessage: "",
  };

  if (transport.transport === "stdio") {
    const command = raw.command;
    if (typeof command !== "string" || !command.trim()) {
      return { ok: false, message: `"${name}" STDIO 설정에는 command 문자열이 필요합니다.` };
    }
    const args = readArgs(raw.args, name);
    if (!args.ok) return args;
    const cwd = readOptionalString(raw.cwd, name, "cwd");
    if (!cwd.ok) return cwd;
    const env = readStringRecord(raw.env, name, "env");
    if (!env.ok) return env;
    return {
      ok: true,
      server: {
        ...base,
        command,
        argsText: args.value,
        cwd: cwd.value,
        env: pairsFromRecord(env.value),
      },
    };
  }

  const url = raw.url;
  if (typeof url !== "string" || !url.trim()) {
    return { ok: false, message: `"${name}" Streamable HTTP 설정에는 url 문자열이 필요합니다.` };
  }
  const headers = readStringRecord(raw.headers, name, "headers");
  if (!headers.ok) return headers;
  return {
    ok: true,
    server: { ...base, url, headers: pairsFromRecord(headers.value) },
  };
}

function readTransport(
  raw: Record<string, unknown>,
): { ok: true; transport: TransportKind } | { ok: false; message: string } {
  const declared = raw.transport ?? raw.type;
  if (declared === "sse") {
    return { ok: false, message: "SSE 전송은 지원하지 않습니다. STDIO 또는 Streamable HTTP를 사용하세요." };
  }
  if (declared === "stdio") return { ok: true, transport: "stdio" };
  if (declared === "streamable-http" || declared === "http") {
    return { ok: true, transport: "streamable-http" };
  }
  if (declared !== undefined) {
    return { ok: false, message: "transport는 stdio 또는 streamable-http여야 합니다." };
  }
  const hasCommand = typeof raw.command === "string";
  const hasUrl = typeof raw.url === "string";
  if (hasCommand && hasUrl) {
    return { ok: false, message: "command와 url이 함께 있으면 transport를 지정하세요." };
  }
  if (hasUrl) return { ok: true, transport: "streamable-http" };
  if (hasCommand) return { ok: true, transport: "stdio" };
  return { ok: false, message: "command 또는 url이 있는 서버 설정이어야 합니다." };
}

function readArgs(
  value: unknown,
  name: string,
): { ok: true; value: string } | { ok: false; message: string } {
  if (value === undefined) return { ok: true, value: "" };
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    return { ok: false, message: `"${name}"의 args는 문자열 배열이어야 합니다.` };
  }
  return { ok: true, value: value.join("\n") };
}

function readOptionalString(
  value: unknown,
  name: string,
  field: string,
): { ok: true; value: string } | { ok: false; message: string } {
  if (value === undefined) return { ok: true, value: "" };
  if (typeof value !== "string") {
    return { ok: false, message: `"${name}"의 ${field}는 문자열이어야 합니다.` };
  }
  return { ok: true, value };
}

function readStringRecord(
  value: unknown,
  name: string,
  field: string,
): { ok: true; value: Record<string, string> | undefined } | { ok: false; message: string } {
  if (value === undefined) return { ok: true, value: undefined };
  if (!isRecord(value)) {
    return { ok: false, message: `"${name}"의 ${field}는 객체여야 합니다.` };
  }
  const record: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "string") {
      return { ok: false, message: `"${name}"의 ${field}.${key} 값은 문자열이어야 합니다.` };
    }
    record[key] = entry;
  }
  return { ok: true, value: record };
}

function pairsFromRecord(record: Record<string, string> | undefined): KeyValue[] {
  if (!record) return [];
  return Object.entries(record).map(([key, value]) => ({
    id: crypto.randomUUID(),
    key,
    value,
  }));
}

function recordFromPairs(items: KeyValue[]): Record<string, string> | undefined {
  const record: Record<string, string> = {};
  for (const item of items) {
    const key = item.key.trim();
    if (!key) continue;
    record[key] = item.value;
  }
  return Object.keys(record).length > 0 ? record : undefined;
}

function uniqueName(name: string, used: Set<string>): string {
  const base = name.trim() || "server";
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  const next = `${base}-${index}`;
  used.add(next);
  return next;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
