"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { EMPTY_RESPONSE_ERROR, NETWORK_ERROR, isApiErrorBody } from "@/lib/chat/errors";
import { MAX_TURNS } from "@/lib/chat/limits";
import { readSse } from "@/lib/chat/read-sse";
import {
  createConversation as createStoredConversation,
  deleteConversation as deleteStoredConversation,
  getServerSessionSnapshot,
  getSessionSnapshot,
  retryHydrate,
  retrySave,
  selectConversation as selectStoredConversation,
  subscribeSession,
  updateSession,
} from "@/lib/chat/session-store";
import { parseToolImages } from "@/lib/chat/image-source";
import type { ChatMessage, ChatTurn, ToolActivity, ToolImage } from "@/lib/chat/types";
import { isRecord } from "@/lib/is-record";

function toTurns(messages: ChatMessage[]): ChatTurn[] {
  return messages
    .filter(
      (message) =>
        message.content.trim().length > 0 &&
        (message.role === "user" || message.status === "complete"),
    )
    .slice(-MAX_TURNS)
    .map((message) => ({ role: message.role, content: message.content.trim() }));
}

function deltaText(data: unknown): string | null {
  if (!isRecord(data)) return null;
  return typeof data.text === "string" && data.text.length > 0 ? data.text : null;
}

function toolStart(data: unknown): ToolActivity | null {
  if (!isRecord(data) || typeof data.id !== "string" || typeof data.name !== "string") return null;
  const args = isRecord(data.arguments) ? data.arguments : {};
  let argumentsText = "";
  try {
    argumentsText = JSON.stringify(args, null, 2);
  } catch {
    argumentsText = "";
  }
  if (argumentsText.length > 2000) argumentsText = `${argumentsText.slice(0, 2000)}…`;
  return {
    id: data.id,
    name: data.name,
    server: typeof data.server === "string" ? data.server : "",
    argumentsText,
    status: "running",
  };
}

function toolFinish(data: unknown): { id: string; isError: boolean; text: string; images?: ToolImage[] } | null {
  if (!isRecord(data) || typeof data.id !== "string") return null;
  const text = typeof data.text === "string" ? data.text.slice(0, 1500) : "";
  return { id: data.id, isError: data.isError === true, text, images: parseToolImages(data.images) };
}

function keptMessage(message: ChatMessage): ChatMessage | null {
  const tools = message.tools?.map((tool) =>
    tool.status === "running"
      ? { ...tool, status: "error" as const, result: tool.result ?? "응답이 중단되었습니다." }
      : tool,
  );
  if (!message.content.trim() && !(tools?.length)) return null;
  return { ...message, status: "complete", tools };
}

export function useChat() {
  const session = useSyncExternalStore(
    subscribeSession,
    getSessionSnapshot,
    getServerSessionSnapshot,
  );
  const [draft, setDraft] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const runRef = useRef(0);
  const messages = session.messages;
  const streaming = messages.some((message) => message.status === "streaming");

  async function streamInto(assistantId: string, turns: ChatTurn[]) {
    const run = ++runRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    let accumulated = "";
    let tools: ToolActivity[] = [];
    let failed = false;

    const update = (patch: Partial<ChatMessage>) => {
      if (runRef.current !== run) return;
      updateSession((current) => ({
        ...current,
        messages: current.messages.map((message) =>
          message.id === assistantId ? { ...message, ...patch } : message,
        ),
      }));
    };

    const settleStopped = () => {
      if (runRef.current !== run) return;
      const kept = keptMessage({
        id: assistantId,
        role: "assistant",
        content: accumulated,
        status: "streaming",
        tools,
      });
      if (!kept) {
        updateSession((current) => ({
          ...current,
          messages: current.messages.filter((message) => message.id !== assistantId),
        }));
        return;
      }
      update({ status: "complete", content: accumulated, tools: kept.tools, error: undefined });
    };

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: turns }),
        signal: controller.signal,
      });
      if (runRef.current !== run) return;

      if (!response.ok || !response.body) {
        failed = true;
        const body: unknown = await response.json().catch(() => null);
        update({ status: "error", error: isApiErrorBody(body) ? body : NETWORK_ERROR });
        return;
      }

      await readSse(response.body, ({ event, data }) => {
        if (runRef.current !== run || failed) return;
        if (event === "delta") {
          const text = deltaText(data);
          if (!text) return;
          accumulated += text;
          update({ content: accumulated, status: "streaming" });
          return;
        }
        if (event === "tool") {
          const tool = toolStart(data);
          if (!tool || tools.some((item) => item.id === tool.id)) return;
          tools = [...tools, tool];
          update({ tools, status: "streaming" });
          return;
        }
        if (event === "tool_result") {
          const result = toolFinish(data);
          if (!result) return;
          tools = tools.map((tool) =>
            tool.id === result.id
              ? {
                  ...tool,
                  status: result.isError ? "error" : "done",
                  result: result.text,
                  images: result.images,
                }
              : tool,
          );
          update({ tools, status: "streaming" });
          return;
        }
        if (event === "error") {
          failed = true;
          update({
            status: "error",
            content: accumulated,
            tools,
            error: isApiErrorBody(data) ? data : NETWORK_ERROR,
          });
        }
      });

      if (runRef.current !== run || failed) return;
      if (controller.signal.aborted) {
        settleStopped();
        return;
      }
      if (!accumulated.trim()) {
        update({ status: "error", tools, error: EMPTY_RESPONSE_ERROR });
        return;
      }
      update({ status: "complete", content: accumulated, tools, error: undefined });
    } catch {
      if (runRef.current !== run || failed) return;
      if (controller.signal.aborted) {
        settleStopped();
        return;
      }
      update({ status: "error", content: accumulated, tools, error: NETWORK_ERROR });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function send(raw: string) {
    const content = raw.trim();
    if (!content || abortRef.current || !session.id) return;

    const user: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content,
      status: "complete",
    };
    const assistant: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      status: "streaming",
    };
    let turns: ChatTurn[] = [];
    updateSession((current) => {
      turns = toTurns([...current.messages, user]);
      return { ...current, messages: [...current.messages, user, assistant] };
    });
    setDraft("");
    void streamInto(assistant.id, turns);
  }

  function retry(assistantId: string) {
    if (abortRef.current) return;
    let turns: ChatTurn[] | null = null;
    updateSession((current) => {
      const index = current.messages.findIndex((message) => message.id === assistantId);
      const target = current.messages[index];
      if (!target || target.role !== "assistant" || target.status !== "error") return current;
      const nextTurns = toTurns(current.messages.slice(0, index));
      if (nextTurns.at(-1)?.role !== "user") return current;
      turns = nextTurns;
      return {
        ...current,
        messages: current.messages.map((message) =>
          message.id === assistantId
            ? { ...message, content: "", tools: undefined, status: "streaming", error: undefined }
            : message,
        ),
      };
    });
    if (!turns) return;
    void streamInto(assistantId, turns);
  }

  function stop() {
    abortRef.current?.abort();
  }

  function leaveCurrent() {
    abortRef.current?.abort();
    runRef.current += 1;
    abortRef.current = null;
    setDraft("");
    updateSession((current) => {
      if (!current.messages.some((message) => message.status === "streaming")) return current;
      return {
        ...current,
        messages: current.messages.flatMap((message) => {
          if (message.status !== "streaming") return [message];
          const kept = keptMessage(message);
          return kept ? [kept] : [];
        }),
      };
    });
  }

  function createConversation() {
    const empty = !messages.some(
      (message) => message.content.trim() || message.status === "error" || (message.tools?.length ?? 0) > 0,
    );
    if (empty) return;
    leaveCurrent();
    createStoredConversation();
  }

  function selectConversation(id: string) {
    if (id === session.id) return;
    leaveCurrent();
    selectStoredConversation(id);
  }

  function deleteConversation(id: string) {
    if (id === session.id) leaveCurrent();
    deleteStoredConversation(id);
  }

  return {
    messages,
    title: session.title,
    sessions: session.sessions,
    activeId: session.id,
    draft,
    setDraft,
    hydrated: session.id.length > 0,
    loadError: session.loadError,
    saveError: session.saveError,
    streaming,
    send,
    retry,
    retryLoad: retryHydrate,
    retrySave,
    stop,
    createConversation,
    selectConversation,
    deleteConversation,
  };
}
