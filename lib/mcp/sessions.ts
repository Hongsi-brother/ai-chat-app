import { Client } from "@modelcontextprotocol/client";
import { readCatalog } from "@/lib/mcp/catalog";
import { openHttpTransport, openStdioTransport } from "@/lib/mcp/transport";
import type { InspectorCatalog, RestoredSession, ServerIdentity } from "@/lib/inspector/types";

const MAX_SESSIONS = 8;
const STORE_KEY = "__aiChatMcpSessions";

export type SessionConfig =
  | {
      transport: "stdio";
      command: string;
      args: string[];
      cwd?: string;
      env?: Record<string, string>;
    }
  | {
      transport: "streamable-http";
      url: string;
      headers?: Record<string, string>;
    };

type SessionSnapshot = {
  id: string;
  name: string;
  config: SessionConfig;
  server: ServerIdentity;
  catalog: InspectorCatalog;
};

type StoredSession = {
  client: Client;
  snapshot?: SessionSnapshot;
};

type SessionStore = Map<string, StoredSession>;

export type OpenedSession = {
  server: ServerIdentity;
  catalog: InspectorCatalog;
  release: () => Promise<void>;
};

export async function openSession(
  id: string,
  name: string,
  config: SessionConfig,
  signal: AbortSignal,
): Promise<OpenedSession> {
  await closeSession(id);
  evictOldest();
  const client = new Client({ name: "ai-chat-app", version: "0.1.0" }, { capabilities: {} });
  const transport =
    config.transport === "stdio"
      ? openStdioTransport(config)
      : openHttpTransport(config);
  sessions().set(id, { client });
  try {
    await client.connect(transport, { signal });
    if (signal.aborted) throw aborted();
    const catalog = await readCatalog(client, signal);
    if (signal.aborted) throw aborted();
    const info = client.getServerVersion();
    const server = {
      name: info?.name ?? "",
      version: info?.version ?? "",
    };
    const current = sessions().get(id);
    if (current?.client === client) {
      current.snapshot = { id, name, config, server, catalog };
    }
    return {
      server,
      catalog,
      release: async () => {
        await closeIfCurrent(id, client);
      },
    };
  } catch (error) {
    await closeIfCurrent(id, client);
    throw error;
  }
}

export function getClient(id: string): Client | undefined {
  return sessions().get(id)?.client;
}

export function listSessions(): RestoredSession[] {
  const ready: RestoredSession[] = [];
  for (const stored of sessions().values()) {
    if (stored.snapshot) ready.push(toRestored(stored.snapshot));
  }
  return ready;
}

export async function closeSession(id: string): Promise<boolean> {
  const current = sessions().get(id);
  if (!current) return false;
  return closeIfCurrent(id, current.client);
}

async function closeIfCurrent(id: string, client: Client): Promise<boolean> {
  const current = sessions().get(id);
  if (current?.client !== client) return false;
  sessions().delete(id);
  await client.close().catch(() => undefined);
  return true;
}

function sessions(): SessionStore {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: SessionStore };
  holder[STORE_KEY] ??= new Map();
  return holder[STORE_KEY];
}

function evictOldest(): void {
  const store = sessions();
  while (store.size >= MAX_SESSIONS) {
    const oldest = store.keys().next().value;
    if (!oldest) return;
    const current = store.get(oldest);
    store.delete(oldest);
    void current?.client.close().catch(() => undefined);
  }
}

function toRestored(snapshot: SessionSnapshot): RestoredSession {
  const shared = {
    id: snapshot.id,
    name: snapshot.name,
    command: "",
    args: [] as string[],
    cwd: "",
    env: {},
    url: "",
    headers: {},
    server: snapshot.server,
    catalog: snapshot.catalog,
  };
  if (snapshot.config.transport === "stdio") {
    return {
      ...shared,
      transport: "stdio",
      command: snapshot.config.command,
      args: snapshot.config.args,
      cwd: snapshot.config.cwd ?? "",
      env: snapshot.config.env ?? {},
    };
  }
  return {
    ...shared,
    transport: "streamable-http",
    url: snapshot.config.url,
    headers: snapshot.config.headers ?? {},
  };
}

function aborted(): Error {
  const error = new Error("The operation was aborted");
  error.name = "AbortError";
  return error;
}
