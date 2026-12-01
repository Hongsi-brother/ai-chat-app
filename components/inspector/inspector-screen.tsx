"use client";

import { PanelLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CapabilityWorkspace } from "@/components/inspector/capability-workspace";
import { ServerRail } from "@/components/inspector/server-rail";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  callInspector,
  closeInspectorSession,
  listInspectorSessions,
  openInspectorSession,
} from "@/lib/inspector/client";
import { loadStoredServers, mergeServers, saveStoredServers } from "@/lib/inspector/server-storage";
import {
  applyServerPatch,
  createServer,
  patchTouchesConnection,
  validateServer,
} from "@/lib/inspector/servers";
import type { CallRequest, InspectorCatalog, InspectorServer } from "@/lib/inspector/types";
import { cn } from "@/lib/utils";
import { NETWORK_ERROR } from "@/lib/chat/errors";

export function InspectorScreen() {
  const [servers, setServers] = useState<InspectorServer[]>([]);
  const [catalogs, setCatalogs] = useState<Record<string, InspectorCatalog>>({});
  const [revisions, setRevisions] = useState<Record<string, number>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [railOpen, setRailOpen] = useState(false);
  const [loadId, setLoadId] = useState(0);
  const [serversReady, setServersReady] = useState(false);
  const [serversError, setServersError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const controllers = useRef(new Map<string, AbortController>());
  const generations = useRef(new Map<string, number>());
  const readyRef = useRef(false);
  const dirtyRef = useRef(false);
  const saveVersion = useRef(0);
  const active = servers.find((server) => server.id === activeId) ?? null;

  useEffect(() => {
    const pending = controllers.current;
    const generationsRef = generations.current;
    return () => {
      for (const [id, controller] of pending) {
        generationsRef.set(id, (generationsRef.get(id) ?? 0) + 1);
        controller.abort();
      }
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    readyRef.current = false;
    dirtyRef.current = false;
    void (async () => {
      try {
        const [saved, live] = await Promise.all([
          loadStoredServers(controller.signal),
          listInspectorSessions(controller.signal).catch((error: unknown) => {
            if (error instanceof Error && error.name === "AbortError") throw error;
            return [];
          }),
        ]);
        if (controller.signal.aborted || dirtyRef.current) return;
        const merged = mergeServers(saved, live);
        setServers(merged.servers);
        setCatalogs(merged.catalogs);
        setActiveId(merged.servers[0]?.id ?? null);
        setServersError(null);
        readyRef.current = true;
        setServersReady(true);
      } catch (error: unknown) {
        if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) return;
        setServersError("서버 목록을 불러오지 못했습니다.");
        setServersReady(false);
      }
    })();
    return () => controller.abort();
  }, [loadId]);

  useEffect(() => {
    if (!readyRef.current || !dirtyRef.current) return;
    const version = ++saveVersion.current;
    const timer = window.setTimeout(() => {
      void saveStoredServers(servers)
        .then(() => {
          if (saveVersion.current === version) setSaveError(null);
        })
        .catch(() => {
          if (saveVersion.current === version) setSaveError("서버 목록을 저장하지 못했습니다.");
        });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [servers]);

  function markTouched() {
    dirtyRef.current = true;
  }

  async function retryServerSave() {
    try {
      await saveStoredServers(servers);
      setSaveError(null);
    } catch {
      setSaveError("서버 목록을 저장하지 못했습니다.");
    }
  }

  function invalidate(id: string, close: boolean) {
    const controller = controllers.current.get(id);
    controllers.current.delete(id);
    generations.current.set(id, (generations.current.get(id) ?? 0) + 1);
    controller?.abort();
    if (close) void closeInspectorSession(id);
    setCatalogs((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function patchServer(id: string, patch: Partial<InspectorServer>) {
    markTouched();
    if (patchTouchesConnection(patch) && patch.status === undefined) invalidate(id, true);
    setServers((current) =>
      current.map((server) => (server.id === id ? applyServerPatch(server, patch) : server)),
    );
  }

  function addServer() {
    markTouched();
    const server = createServer(`서버 ${servers.length + 1}`);
    setServers((current) => [...current, server]);
    setActiveId(server.id);
    setRailOpen(true);
  }

  function deleteServer(id: string) {
    markTouched();
    invalidate(id, true);
    const index = servers.findIndex((server) => server.id === id);
    const next = servers.filter((server) => server.id !== id);
    setServers(next);
    if (activeId === id) {
      const neighbor = next[index] ?? next[index - 1] ?? null;
      setActiveId(neighbor?.id ?? null);
    }
  }

  function connect(id: string) {
    markTouched();
    const server = servers.find((item) => item.id === id);
    if (!server || server.status === "connecting") return;
    const issue = validateServer(server);
    if (issue) {
      patchServer(id, { status: "error", statusMessage: issue });
      return;
    }
    invalidate(id, false);
    const generation = generations.current.get(id) ?? 0;
    const controller = new AbortController();
    controllers.current.set(id, controller);
    setServers((current) =>
      current.map((item) =>
        item.id === id ? { ...item, status: "connecting", statusMessage: "" } : item,
      ),
    );
    void openInspectorSession(server, controller.signal)
      .then((opened) => {
        if (generations.current.get(id) !== generation) return;
        const identity = [opened.server.name, opened.server.version].filter(Boolean).join(" ");
        setCatalogs((current) => ({ ...current, [id]: opened.catalog }));
        setRevisions((current) => ({ ...current, [id]: (current[id] ?? 0) + 1 }));
        setServers((current) =>
          current.map((item) =>
            item.id === id
              ? { ...item, status: "connected", statusMessage: identity || item.name }
              : item,
          ),
        );
      })
      .catch((error: unknown) => {
        if (generations.current.get(id) !== generation) return;
        if (error instanceof Error && error.name === "AbortError") return;
        const message = error instanceof Error ? error.message : NETWORK_ERROR.message;
        setServers((current) =>
          current.map((item) =>
            item.id === id ? { ...item, status: "error", statusMessage: message } : item,
          ),
        );
      })
      .finally(() => {
        if (controllers.current.get(id) === controller) controllers.current.delete(id);
      });
  }

  function disconnect(id: string) {
    markTouched();
    invalidate(id, true);
    setServers((current) =>
      current.map((item) =>
        item.id === id ? { ...item, status: "disconnected", statusMessage: "" } : item,
      ),
    );
  }

  function replaceServers(next: InspectorServer[]) {
    markTouched();
    for (const server of servers) invalidate(server.id, true);
    setServers(next);
    setActiveId(next[0]?.id ?? null);
    setRailOpen(true);
  }

  function call(id: string, request: CallRequest, signal: AbortSignal) {
    return callInspector(id, request, signal);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="md:hidden"
          aria-label="서버 설정"
          aria-expanded={railOpen}
          aria-controls="inspector-server-rail"
          onClick={() => setRailOpen(true)}
        >
          <PanelLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold">MCP 인스펙터</h1>
          <p className="text-muted-foreground truncate text-xs">
            서버를 추가하고 tools, resources, prompts를 살펴봅니다.
          </p>
          {saveError ? (
            <div role="alert" className="mt-1 flex items-center gap-2">
              <p className="text-destructive truncate text-xs">{saveError}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void retryServerSave()}>
                다시 저장
              </Button>
            </div>
          ) : null}
        </div>
        <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
          채팅
        </Link>
      </header>
      <div className="flex min-h-0 flex-1">
        {serversError ? (
          <div role="alert" className="flex flex-1 items-center justify-center p-6">
            <div className="max-w-sm text-center">
              <p className="text-sm">{serversError}</p>
              <Button
                type="button"
                className="mt-4"
                onClick={() => {
                  readyRef.current = false;
                  dirtyRef.current = false;
                  setServersReady(false);
                  setServersError(null);
                  setLoadId((value) => value + 1);
                }}
              >
                다시 시도
              </Button>
            </div>
          </div>
        ) : !serversReady ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <p className="text-muted-foreground text-sm">서버 목록을 불러오는 중…</p>
          </div>
        ) : (
          <>
            {railOpen ? (
              <button
                type="button"
                className="fixed inset-0 z-20 bg-black/40 md:hidden"
                aria-label="서버 설정 닫기"
                onClick={() => setRailOpen(false)}
              />
            ) : null}
            <ServerRail
              open={railOpen}
              servers={servers}
              activeId={active?.id ?? null}
              onClose={() => setRailOpen(false)}
              onSelect={(id) => {
                setActiveId(id);
              }}
              onAdd={addServer}
              onDelete={deleteServer}
              onPatch={patchServer}
              onConnect={connect}
              onDisconnect={disconnect}
              onReplace={replaceServers}
            />
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              {active ? (
                <CapabilityWorkspace
                  key={`${active.id}:${revisions[active.id] ?? 0}`}
                  server={active}
                  catalog={catalogs[active.id] ?? null}
                  onOpenSettings={() => setRailOpen(true)}
                  onCall={(request, signal) => call(active.id, request, signal)}
                />
              ) : (
                <div className="flex flex-1 items-center justify-center p-6">
                  <div className="max-w-sm text-center">
                    <h2 className="text-base font-semibold">서버가 없습니다</h2>
                    <p className="text-muted-foreground mt-2 text-sm">
                      서버를 추가하거나 JSON 설정을 가져오세요.
                    </p>
                    <Button type="button" className="mt-4" onClick={addServer}>
                      서버 추가
                    </Button>
                  </div>
                </div>
              )}
            </main>
          </>
        )}
      </div>
    </div>
  );
}
