import { MAX_STORED_MESSAGES, MAX_STORED_SESSIONS, SESSION_TITLE_LIMIT } from "@/lib/chat/limits";
import { isApiErrorBody } from "@/lib/chat/errors";
import { parseToolImages } from "@/lib/chat/image-source";
import type { ChatMessage, ToolActivity } from "@/lib/chat/types";
import { isRecord } from "@/lib/is-record";

const SESSION_STORAGE_KEY = "ai-chat:sessions";
const LEGACY_SESSION_KEY = "ai-chat:session";

export type StoredConversation = {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
};

export type StoredLibrary = {
  activeId: string;
  sessions: StoredConversation[];
};

export function conversationTitle(messages: ChatMessage[]): string {
  const first = messages.find((message) => message.role === "user" && message.content.trim());
  if (!first) return "새 대화";
  const text = first.content.trim().replace(/\s+/g, " ");
  if (text.length <= SESSION_TITLE_LIMIT) return text;
  return `${text.slice(0, SESSION_TITLE_LIMIT)}…`;
}

function parseMessage(value: unknown): ChatMessage | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length === 0 || value.id.length > 80) return null;
  if (value.role !== "user" && value.role !== "assistant") return null;
  if (typeof value.content !== "string" || value.content.length > 1_600_000) return null;
  const tools = value.role === "assistant" ? parseTools(value.tools) : undefined;
  if (!value.content.trim() && value.status !== "error" && !tools?.length) return null;

  const status = value.status === "error" ? "error" : "complete";
  const error = status === "error" && isApiErrorBody(value.error) ? value.error : undefined;
  if (status === "error" && !error && !value.content.trim() && !tools?.length) return null;

  return {
    id: value.id,
    role: value.role,
    content: value.content,
    status,
    error,
    tools,
  };
}

function parseMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  const messages: ChatMessage[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const message = parseMessage(item);
    if (!message || seen.has(message.id)) continue;
    seen.add(message.id);
    messages.push(message);
  }
  return messages.slice(-MAX_STORED_MESSAGES);
}

function parseConversation(value: unknown): StoredConversation | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id || value.id.length > 80) {
    return null;
  }
  const messages = parseMessages(value.messages);
  const updatedAt =
    typeof value.updatedAt === "string" && value.updatedAt
      ? value.updatedAt
      : new Date().toISOString();
  return {
    id: value.id,
    title: conversationTitle(messages),
    updatedAt,
    messages,
  };
}

export function parseLibraryValue(value: unknown): StoredLibrary | null {
  if (!isRecord(value) || !Array.isArray(value.sessions)) return null;

  const sessions: StoredConversation[] = [];
  const seen = new Set<string>();
  for (const item of value.sessions) {
    const session = parseConversation(item);
    if (!session || seen.has(session.id)) continue;
    seen.add(session.id);
    sessions.push(session);
  }
  if (sessions.length === 0) return null;

  sessions.sort((left, right) => (left.updatedAt < right.updatedAt ? 1 : -1));
  const limited = sessions.slice(0, MAX_STORED_SESSIONS);
  const activeId =
    typeof value.activeId === "string" && limited.some((session) => session.id === value.activeId)
      ? value.activeId
      : limited[0].id;
  return { activeId, sessions: limited };
}

function parseLibrary(raw: string): StoredLibrary | null {
  try {
    return parseLibraryValue(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function parseTools(value: unknown): ToolActivity[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const tools: ToolActivity[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || !item.id || item.id.length > 40) continue;
    if (typeof item.name !== "string" || !item.name || item.name.length > 200) continue;
    if (item.status !== "done" && item.status !== "error" && item.status !== "running") continue;
    const server = typeof item.server === "string" ? item.server.slice(0, 80) : "";
    const argumentsText = typeof item.argumentsText === "string" ? item.argumentsText.slice(0, 2000) : "";
    const result = typeof item.result === "string" ? item.result.slice(0, 1500) : undefined;
    tools.push({
      id: item.id,
      name: item.name,
      server,
      argumentsText,
      status: item.status === "done" ? "done" : "error",
      result: item.status === "running" ? result ?? "응답이 중단되었습니다." : result,
      images: parseToolImages(item.images),
    });
    if (tools.length >= 12) break;
  }
  return tools.length > 0 ? tools : undefined;
}

function storedTools(message: ChatMessage): ToolActivity[] | undefined {
  if (!message.tools?.length) return undefined;
  return message.tools.slice(0, 12).map((tool) =>
    tool.status === "running"
      ? { ...tool, status: "error" as const, result: tool.result ?? "응답이 중단되었습니다." }
      : {
          ...tool,
          argumentsText: tool.argumentsText.slice(0, 2000),
          result: tool.result?.slice(0, 1500),
          images: parseToolImages(tool.images),
        },
  );
}

function persistable(messages: ChatMessage[]): ChatMessage[] {
  return messages
    .filter((message) => message.content.trim() || message.status === "error" || (message.tools?.length ?? 0) > 0)
    .slice(-MAX_STORED_MESSAGES)
    .map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      status: message.status === "streaming" ? ("complete" as const) : message.status,
      error: message.status === "error" ? message.error : undefined,
      tools: storedTools(message),
    }));
}

function normalized(library: StoredLibrary): StoredLibrary {
  return {
    activeId: library.activeId,
    sessions: library.sessions.slice(0, MAX_STORED_SESSIONS).map((session) => {
      const messages = persistable(session.messages);
      return {
        id: session.id,
        title: conversationTitle(messages),
        updatedAt: session.updatedAt,
        messages,
      };
    }),
  };
}

export async function saveLibrary(library: StoredLibrary, keepalive = false): Promise<void> {
  const response = await fetch("/api/library", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(normalized(library)),
    keepalive,
  });
  if (!response.ok) throw new Error("save failed");
}

export async function loadLibrary(): Promise<StoredLibrary | null> {
  const response = await fetch("/api/library", { cache: "no-store" });
  if (!response.ok) throw new Error("load failed");
  const body: unknown = await response.json();
  if (!isRecord(body)) return null;
  return parseLibraryValue(body.library);
}

export function readLocalLibrary(): StoredLibrary | null {
  if (typeof window === "undefined") return null;

  const current = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (current) {
    const library = parseLibrary(current);
    if (library) return library;
  }

  const legacy = window.localStorage.getItem(LEGACY_SESSION_KEY);
  if (!legacy) return null;
  try {
    const session = parseConversation(JSON.parse(legacy) as unknown);
    if (!session) return null;
    return { activeId: session.id, sessions: [session] };
  } catch {
    return null;
  }
}

export function clearLocalLibrary(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
  window.localStorage.removeItem(LEGACY_SESSION_KEY);
}
