"use client";

import { PanelLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ChatComposer } from "@/components/chat/chat-composer";
import { ConversationSidebar } from "@/components/chat/conversation-sidebar";
import { MessageList } from "@/components/chat/message-list";
import { PublicPcBanner } from "@/components/chat/public-pc-banner";
import { useChat } from "@/hooks/use-chat";
import { listInspectorSessions } from "@/lib/inspector/client";
import { cn } from "@/lib/utils";

export function ChatScreen({ model }: { model: string }) {
  const chat = useChat();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [connected, setConnected] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void listInspectorSessions(controller.signal)
      .then((sessions) => setConnected(sessions.length))
      .catch(() => setConnected(null));
    return () => controller.abort();
  }, []);

  function closeSidebar() {
    setSidebarOpen(false);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PublicPcBanner />
      <div className="flex min-h-0 flex-1">
        {sidebarOpen ? (
          <button
            type="button"
            className="fixed inset-0 z-20 bg-black/40 md:hidden"
            aria-label="대화 목록 닫기"
            onClick={closeSidebar}
          />
        ) : null}
        <ConversationSidebar
          open={sidebarOpen}
          sessions={chat.sessions}
          activeId={chat.activeId}
          onClose={closeSidebar}
          onCreate={() => {
            chat.createConversation();
            closeSidebar();
          }}
          onSelect={(id) => {
            chat.selectConversation(id);
            closeSidebar();
          }}
          onDelete={chat.deleteConversation}
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
            <header className="flex items-center gap-3 border-b px-4 py-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="md:hidden"
                aria-label="대화 목록"
                aria-expanded={sidebarOpen}
                aria-controls="conversation-sidebar"
                onClick={() => setSidebarOpen(true)}
              >
                <PanelLeft />
              </Button>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-base font-semibold">
                  {chat.hydrated ? chat.title : "채팅"}
                </h1>
                <p className="text-muted-foreground mt-1 truncate text-xs">
                  <span className="text-foreground">{model}</span>
                  {connected === null
                    ? ""
                    : connected === 0
                      ? " · 연결된 MCP 서버 없음"
                      : ` · 연결된 MCP 서버 ${connected}`}
                </p>
              </div>
              <Link href="/inspector" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0")}>
                MCP 인스펙터
              </Link>
            </header>
            <MessageList
              messages={chat.messages}
              hydrated={chat.hydrated}
              streaming={chat.streaming}
              loadError={chat.loadError}
              onRetry={chat.retry}
              onRetryLoad={chat.retryLoad}
            />
            {chat.saveError ? (
              <div role="alert" className="flex items-center justify-between gap-3 px-4 pt-3 text-sm">
                <p className="text-destructive">{chat.saveError}</p>
                <Button type="button" variant="outline" size="sm" onClick={chat.retrySave}>
                  다시 저장
                </Button>
              </div>
            ) : null}
            <ChatComposer
              draft={chat.draft}
              ready={chat.hydrated}
              streaming={chat.streaming}
              onDraft={chat.setDraft}
              onSend={chat.send}
              onStop={chat.stop}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
