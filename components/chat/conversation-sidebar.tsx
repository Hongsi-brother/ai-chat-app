"use client";

import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ConversationSummary } from "@/lib/chat/session-store";
import { cn } from "@/lib/utils";

type ConversationSidebarProps = {
  open: boolean;
  sessions: ConversationSummary[];
  activeId: string;
  onClose: () => void;
  onCreate: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
};

export function ConversationSidebar({
  open,
  sessions,
  activeId,
  onClose,
  onCreate,
  onSelect,
  onDelete,
}: ConversationSidebarProps) {
  return (
    <aside
      id="conversation-sidebar"
      className={cn(
        "bg-background z-30 w-64 shrink-0 flex-col border-r",
        "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:max-w-[80vw]",
        open ? "flex" : "hidden md:flex",
      )}
    >
      <div className="flex items-center gap-2 border-b p-3">
        <Button type="button" className="flex-1" onClick={onCreate}>
          <Plus />
          새 대화
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="대화 목록 닫기"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      <nav aria-label="대화 목록" className="min-h-0 flex-1 overflow-y-auto p-2">
        {sessions.length === 0 ? (
          <p className="text-muted-foreground px-2 py-1 text-sm">대화를 불러오는 중…</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {sessions.map((session) => {
              const selected = session.id === activeId;
              return (
                <li key={session.id} className={cn("flex items-center rounded-lg", selected && "bg-muted")}>
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate px-2 py-1.5 text-left text-sm"
                    aria-current={selected ? "page" : undefined}
                    title={session.title}
                    onClick={() => onSelect(session.id)}
                  >
                    {session.title}
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`${session.title} 삭제`}
                    onClick={() => onDelete(session.id)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </aside>
  );
}
