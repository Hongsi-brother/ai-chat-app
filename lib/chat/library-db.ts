import { parseLibraryValue, type StoredLibrary } from "@/lib/chat/session-storage";
import { createSupabaseClient } from "@/lib/supabase/server";
import { throwIfDbError } from "@/lib/supabase/result";

type ImageRow = {
  mime_type: string;
  src: string;
  position: number;
};

type ToolRow = {
  id: string;
  name: string;
  server: string;
  arguments_text: string;
  status: string;
  result: string | null;
  position: number;
  tool_images: ImageRow[] | ImageRow | null;
};

type MessageRow = {
  id: string;
  role: string;
  content: string;
  status: string;
  error: unknown;
  position: number;
  message_tools: ToolRow[] | ToolRow | null;
};

type ConversationRow = {
  id: string;
  title: string;
  updated_at: string;
  messages: MessageRow[] | MessageRow | null;
};

const LIBRARY_COLUMNS = `
  id,
  title,
  updated_at,
  messages (
    id,
    role,
    content,
    status,
    error,
    position,
    message_tools (
      id,
      name,
      server,
      arguments_text,
      status,
      result,
      position,
      tool_images (
        mime_type,
        src,
        position
      )
    )
  )
`;

export async function loadChatLibrary(): Promise<StoredLibrary | null> {
  const supabase = createSupabaseClient();
  const [conversations, state] = await Promise.all([
    supabase.from("conversations").select(LIBRARY_COLUMNS).order("updated_at", { ascending: false }),
    supabase.from("library_state").select("active_conversation_id").eq("id", 1).maybeSingle(),
  ]);
  throwIfDbError("library", conversations.error, "대화를 불러오지 못했습니다.");
  throwIfDbError("library", state.error, "대화를 불러오지 못했습니다.");

  const rows = asArray(conversations.data as ConversationRow[] | ConversationRow | null);
  if (rows.length === 0) return null;

  const sessions = rows.map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updated_at,
    messages: asArray(row.messages)
      .sort((left, right) => left.position - right.position)
      .map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        status: message.status,
        error: message.error,
        tools: asArray(message.message_tools)
          .sort((left, right) => left.position - right.position)
          .map((tool) => ({
            id: tool.id,
            name: tool.name,
            server: tool.server,
            argumentsText: tool.arguments_text,
            status: tool.status,
            result: tool.result,
            images: asArray(tool.tool_images)
              .sort((left, right) => left.position - right.position)
              .map((image) => ({ mimeType: image.mime_type, src: image.src })),
          })),
      })),
  }));

  const activeId = state.data?.active_conversation_id;
  return parseLibraryValue({
    activeId: typeof activeId === "string" ? activeId : sessions[0]?.id,
    sessions,
  });
}

export async function saveChatLibrary(library: StoredLibrary): Promise<void> {
  const supabase = createSupabaseClient();
  const { error } = await supabase.rpc("save_chat_library", { payload: library });
  throwIfDbError("library", error, "대화를 저장하지 못했습니다.");
}

function asArray<T>(value: T[] | T | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}
