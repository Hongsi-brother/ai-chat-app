"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { MarkdownMessage } from "@/components/chat/markdown-message";
import { ToolCard } from "@/components/chat/tool-card";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@/lib/chat/types";
import { cn } from "@/lib/utils";

type MessageListProps = {
  messages: ChatMessage[];
  hydrated: boolean;
  streaming: boolean;
  loadError: string | null;
  onRetry: (id: string) => void;
  onRetryLoad: () => void;
};

export function MessageList({
  messages,
  hydrated,
  streaming,
  loadError,
  onRetry,
  onRetryLoad,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);

  function onScroll() {
    const element = containerRef.current;
    if (!element) return;
    stickRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
  }

  useEffect(() => {
    const element = containerRef.current;
    if (!element || !stickRef.current) return;
    element.scrollTop = element.scrollHeight;
  }, [messages]);

  return (
    <div
      ref={containerRef}
      onScroll={onScroll}
      className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
    >
      {loadError ? (
        <div role="alert" className="mb-4 flex flex-col items-start gap-2">
          <p className="text-sm">{loadError}</p>
          <Button type="button" variant="outline" size="sm" onClick={onRetryLoad}>
            <RotateCcw />
            다시 시도
          </Button>
        </div>
      ) : null}

      {!hydrated && !loadError ? (
        <p className="text-muted-foreground text-sm">대화를 불러오는 중…</p>
      ) : null}

      {hydrated && messages.length === 0 ? (
        <div className="flex h-full items-center justify-center px-6 text-center">
          <p className="text-muted-foreground max-w-sm text-sm">
            메시지를 보내면 Gemini 답이 여기에 쌓입니다. 인스펙터에 연결한 MCP 도구도 답에 쓸 수 있습니다.
          </p>
        </div>
      ) : null}

      <ol role="log" aria-label="대화" aria-relevant="additions" className="flex flex-col gap-4">
        {messages.map((message) => {
          const isUser = message.role === "user";
          return (
            <li key={message.id} className={cn("flex", isUser ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "flex min-w-0 max-w-[85%] flex-col gap-1",
                  isUser ? "items-end" : "w-full",
                )}
              >
                <p className="text-muted-foreground px-1 text-xs">{isUser ? "나" : "Gemini"}</p>
                <article
                  aria-busy={message.status === "streaming" || undefined}
                  className={cn(
                    "min-w-0 rounded-2xl px-3 py-2 text-sm",
                    isUser ? "bg-primary text-primary-foreground" : "bg-muted w-full",
                  )}
                >
                  {message.tools?.length ? (
                    <div className="mb-2 flex flex-col gap-2">
                      {message.tools.map((tool) => (
                        <ToolCard key={tool.id} tool={tool} />
                      ))}
                    </div>
                  ) : null}
                  {message.status === "streaming" && message.content.length === 0 && !message.tools?.length ? (
                    <p role="status">응답 생성 중…</p>
                  ) : isUser ? (
                    <p className="break-words whitespace-pre-wrap">{message.content}</p>
                  ) : (
                    <MarkdownMessage
                      content={message.content}
                      streaming={message.status === "streaming"}
                    />
                  )}
                  {message.error ? (
                    <p role="alert" className="text-destructive mt-2 text-sm">
                      {message.error.message}
                    </p>
                  ) : null}
                </article>
                {message.status === "error" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={streaming}
                    onClick={() => onRetry(message.id)}
                  >
                    <RotateCcw />
                    다시 시도
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
