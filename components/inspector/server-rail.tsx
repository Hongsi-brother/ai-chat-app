"use client";

import { Download, Plus, Trash2, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { ConnectionForm } from "@/components/inspector/connection-form";
import { ConnectionStatus } from "@/components/inspector/connection-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CONFIG_EXAMPLE, parseServerConfig, serializeServerConfig } from "@/lib/inspector/config-file";
import { transportLabel } from "@/lib/inspector/servers";
import type { InspectorServer } from "@/lib/inspector/types";
import { cn } from "@/lib/utils";

type Notice = { tone: "info" | "error"; text: string };

type ServerRailProps = {
  open: boolean;
  servers: InspectorServer[];
  activeId: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onPatch: (id: string, patch: Partial<InspectorServer>) => void;
  onConnect: (id: string) => void;
  onDisconnect: (id: string) => void;
  onReplace: (servers: InspectorServer[]) => void;
};

export function ServerRail({
  open,
  servers,
  activeId,
  onClose,
  onSelect,
  onAdd,
  onDelete,
  onPatch,
  onConnect,
  onDisconnect,
  onReplace,
}: ServerRailProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const active = servers.find((server) => server.id === activeId) ?? null;

  function exportConfig() {
    const blob = new Blob([serializeServerConfig(servers)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mcp-servers.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice({ tone: "info", text: "mcp-servers.json을 내려받았습니다." });
  }

  function importFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const parsed = parseServerConfig(text);
      if (!parsed.ok) {
        setNotice({ tone: "error", text: parsed.message });
        return;
      }
      onReplace(parsed.servers);
      setNotice({
        tone: "info",
        text: `서버 ${parsed.servers.length}개로 목록을 바꿨습니다.`,
      });
    };
    reader.onerror = () => {
      setNotice({ tone: "error", text: "파일을 읽지 못했습니다." });
    };
    reader.readAsText(file);
  }

  return (
    <aside
      id="inspector-server-rail"
      className={cn(
        "bg-background z-30 w-[22.5rem] max-w-[85vw] shrink-0 flex-col border-r",
        "max-md:fixed max-md:inset-y-0 max-md:left-0",
        open ? "flex" : "hidden md:flex",
      )}
    >
      <div className="flex items-center gap-2 border-b p-3">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">MCP 서버</h2>
        <Button type="button" variant="ghost" size="icon" className="md:hidden" aria-label="서버 설정 닫기" onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="flex flex-col gap-2 border-b p-3">
        <Button type="button" onClick={onAdd}>
          <Plus />
          서버 추가
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={() => fileRef.current?.click()}>
            <Upload />
            가져오기
          </Button>
          <Button type="button" variant="outline" className="flex-1" disabled={servers.length === 0} onClick={exportConfig}>
            <Download />
            내보내기
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-label="MCP 설정 JSON 가져오기"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) importFile(file);
          }}
        />
        {notice ? (
          <p role={notice.tone === "error" ? "alert" : "status"} className={cn("text-xs", notice.tone === "error" ? "text-destructive" : "text-muted-foreground")}>
            {notice.text}
          </p>
        ) : (
          <p className="text-muted-foreground text-xs">mcpServers JSON을 가져오거나 내보냅니다. 목록은 데이터베이스에 저장됩니다.</p>
        )}
        <details className="text-xs">
          <summary className="text-muted-foreground cursor-pointer">설정 형식</summary>
          <pre className="bg-muted mt-2 max-h-40 overflow-auto rounded-lg p-2 font-mono whitespace-pre-wrap">{CONFIG_EXAMPLE}</pre>
        </details>
      </div>
      <nav aria-label="MCP 서버 목록" className="max-h-40 shrink-0 overflow-y-auto border-b p-2">
        {servers.length === 0 ? (
          <p className="text-muted-foreground px-2 py-1 text-sm">서버가 없습니다.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {servers.map((server) => {
              const selected = server.id === activeId;
              return (
                <li key={server.id} className={cn("flex items-start rounded-lg", selected && "bg-muted")}>
                  <button
                    type="button"
                    className="min-w-0 flex-1 px-2 py-1.5 text-left"
                    aria-current={selected ? "true" : undefined}
                    onClick={() => onSelect(server.id)}
                  >
                    <span className="block truncate text-sm font-medium">{server.name || "이름 없음"}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">{transportLabel(server.transport)}</Badge>
                      <ConnectionStatus status={server.status} />
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="mt-1"
                    aria-label={`${server.name || "서버"} 삭제`}
                    onClick={() => onDelete(server.id)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {active ? (
          <ConnectionForm
            server={active}
            onPatch={(patch) => onPatch(active.id, patch)}
            onConnect={() => onConnect(active.id)}
            onDisconnect={() => onDisconnect(active.id)}
            onDelete={() => onDelete(active.id)}
          />
        ) : (
          <p className="text-muted-foreground p-4 text-sm">서버를 추가하면 전송 방식을 설정할 수 있습니다.</p>
        )}
      </div>
    </aside>
  );
}
