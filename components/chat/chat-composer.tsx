"use client";

import { Send, Square } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { matchPromptHints, type PromptHint } from "@/lib/chat/prompt-hints";
import { cn } from "@/lib/utils";

type ChatComposerProps = {
  draft: string;
  ready: boolean;
  streaming: boolean;
  onDraft: (value: string) => void;
  onSend: (value: string) => void;
  onStop: () => void;
};

function resize(element: HTMLTextAreaElement) {
  element.style.height = "0px";
  element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
}

export function ChatComposer({ draft, ready, streaming, onDraft, onSend, onStop }: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const [indexState, setIndexState] = useState({ draft, index: 0 });
  const hints = matchPromptHints(draft);
  const showHints = hints.length > 0 && closedFor !== draft;
  const activeIndex = indexState.draft === draft ? indexState.index : 0;

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    resize(element);
  }, [draft]);

  useEffect(() => {
    if (!ready) return;
    textareaRef.current?.focus();
  }, [ready]);

  function move(index: number) {
    setIndexState({ draft, index });
  }

  function pick(hint: PromptHint) {
    onDraft(hint.insert);
    setClosedFor(null);
    requestAnimationFrame(() => {
      const element = textareaRef.current;
      if (!element) return;
      element.focus();
      const end = hint.insert.length;
      element.setSelectionRange(end, end);
      resize(element);
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.key === "Process") return;

    if (showHints && event.key === "ArrowDown") {
      event.preventDefault();
      move((activeIndex + 1) % hints.length);
      return;
    }
    if (showHints && event.key === "ArrowUp") {
      event.preventDefault();
      move((activeIndex - 1 + hints.length) % hints.length);
      return;
    }
    if (event.key === "Escape") {
      if (showHints) {
        event.preventDefault();
        setClosedFor(draft);
        return;
      }
      if (streaming) onStop();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!ready) return;
      if (showHints) {
        const hint = hints[activeIndex];
        if (hint) pick(hint);
        return;
      }
      onSend(draft);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (streaming || !ready) return;
    onSend(draft);
  }

  return (
    <form onSubmit={onSubmit} className="relative border-t px-4 py-3">
      {showHints ? (
        <ul
          id="prompt-hints"
          role="listbox"
          aria-label="프롬프트 힌트"
          className="bg-popover text-popover-foreground absolute inset-x-4 bottom-full z-10 mb-2 overflow-hidden rounded-lg border shadow-md"
        >
          {hints.map((hint, index) => (
            <li key={hint.id} role="presentation">
              <button
                type="button"
                role="option"
                id={`prompt-hint-${hint.id}`}
                aria-selected={index === activeIndex}
                className={cn(
                  "flex w-full items-baseline gap-3 px-3 py-2 text-left text-sm",
                  index === activeIndex && "bg-accent",
                )}
                onMouseEnter={() => move(index)}
                onClick={() => pick(hint)}
              >
                <span className="font-medium">{hint.command}</span>
                <span className="text-muted-foreground truncate">{hint.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <label htmlFor="chat-message" className="sr-only">
        메시지
      </label>
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          id="chat-message"
          value={draft}
          rows={1}
          placeholder="메시지를 입력하세요"
          enterKeyHint="send"
          aria-controls={showHints ? "prompt-hints" : undefined}
          aria-activedescendant={
            showHints ? `prompt-hint-${hints[activeIndex]?.id ?? ""}` : undefined
          }
          disabled={!ready}
          className="border-input bg-background ring-ring/50 max-h-40 min-h-10 w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-3 disabled:opacity-60"
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {streaming ? (
          <Button type="button" variant="outline" onClick={onStop}>
            <Square />
            중지
          </Button>
        ) : (
          <Button type="submit" disabled={!ready || !draft.trim()}>
            <Send />
            보내기
          </Button>
        )}
      </div>
      <p className="text-muted-foreground mt-2 text-xs">
        / 를 입력하면 프롬프트 힌트가 열립니다. Enter로 보내고, Shift+Enter로 줄을 바꿉니다.
      </p>
    </form>
  );
}
