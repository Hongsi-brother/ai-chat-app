import { parseStoredServers } from "@/lib/inspector/server-record";
import type { InspectorServer } from "@/lib/inspector/types";
import { createSupabaseClient } from "@/lib/supabase/server";
import { throwIfDbError } from "@/lib/supabase/result";

type EntryRow = {
  id: string;
  kind: string;
  entry_key: string;
  entry_value: string;
  position: number;
};

type ServerRow = {
  id: string;
  name: string;
  transport: string;
  command: string;
  args_text: string;
  cwd: string;
  url: string;
  status: string;
  status_message: string;
  position: number;
  mcp_server_entries: EntryRow[] | EntryRow | null;
};

const SERVER_COLUMNS = `
  id,
  name,
  transport,
  command,
  args_text,
  cwd,
  url,
  status,
  status_message,
  position,
  mcp_server_entries (
    id,
    kind,
    entry_key,
    entry_value,
    position
  )
`;

export async function loadMcpServers(): Promise<InspectorServer[]> {
  const supabase = createSupabaseClient();
  const { data, error } = await supabase
    .from("mcp_servers")
    .select(SERVER_COLUMNS)
    .order("position", { ascending: true });
  throwIfDbError("mcp-servers", error, "MCP 서버를 불러오지 못했습니다.");

  const rows = asArray(data as ServerRow[] | ServerRow | null).sort(
    (left, right) => left.position - right.position,
  );
  const servers = parseStoredServers(rows.map(toServer));
  if (!servers) {
    throwIfDbError("mcp-servers", { code: "invalid_row" }, "MCP 서버를 불러오지 못했습니다.");
  }
  return servers ?? [];
}

export async function saveMcpServers(servers: InspectorServer[]): Promise<void> {
  const supabase = createSupabaseClient();
  const { error } = await supabase.rpc("save_mcp_servers", { payload: servers });
  throwIfDbError("mcp-servers", error, "MCP 서버를 저장하지 못했습니다.");
}

function toServer(row: ServerRow): unknown {
  const entries = asArray(row.mcp_server_entries).sort((left, right) => left.position - right.position);
  return {
    id: row.id,
    name: row.name,
    transport: row.transport,
    command: row.command,
    argsText: row.args_text,
    cwd: row.cwd,
    env: pairs(entries, "env"),
    url: row.url,
    headers: pairs(entries, "header"),
    status: row.status,
    statusMessage: row.status_message,
  };
}

function pairs(entries: EntryRow[], kind: "env" | "header") {
  return entries
    .filter((entry) => entry.kind === kind)
    .map((entry) => ({ id: entry.id, key: entry.entry_key, value: entry.entry_value }));
}

function asArray<T>(value: T[] | T | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}
