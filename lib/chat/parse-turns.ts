import { MAX_TURNS, MAX_TURN_CHARS } from "@/lib/chat/limits";
import type { ChatTurn } from "@/lib/chat/types";
import { isRecord } from "@/lib/is-record";

export function parseChatTurns(body: unknown): ChatTurn[] | null {
  if (!isRecord(body) || !Array.isArray(body.messages)) return null;
  if (body.messages.length === 0 || body.messages.length > MAX_TURNS) return null;

  const turns: ChatTurn[] = [];
  for (const message of body.messages) {
    if (!isRecord(message)) return null;
    const { role, content } = message;
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string") return null;
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > MAX_TURN_CHARS) return null;
    turns.push({ role, content: trimmed });
  }

  if (turns[turns.length - 1]?.role !== "user") return null;
  return turns;
}
