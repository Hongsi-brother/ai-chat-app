"use client";

import { ConnectionStatus } from "@/components/inspector/connection-status";
import { PromptPanel } from "@/components/inspector/prompt-panel";
import { ResourcePanel } from "@/components/inspector/resource-panel";
import { ToolPanel } from "@/components/inspector/tool-panel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { transportLabel } from "@/lib/inspector/servers";
import type { CallRequest, CallResult, InspectorCatalog, InspectorServer } from "@/lib/inspector/types";

type CapabilityWorkspaceProps = {
  server: InspectorServer;
  catalog: InspectorCatalog | null;
  onOpenSettings: () => void;
  onCall: (request: CallRequest, signal: AbortSignal) => Promise<CallResult>;
};

export function CapabilityWorkspace({ server, catalog, onOpenSettings, onCall }: CapabilityWorkspaceProps) {
  if (server.status !== "connected" || !catalog) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <div className="max-w-md text-center">
          <h2 className="text-base font-semibold">{server.name || "이름 없음"}</h2>
          <p className="text-muted-foreground mt-1 text-sm">{transportLabel(server.transport)}</p>
          <div className="mt-3 flex justify-center">
            <ConnectionStatus status={server.status} />
          </div>
          {server.statusMessage ? (
            <p className="text-destructive mt-3 text-sm" role="alert">
              {server.statusMessage}
            </p>
          ) : (
            <p className="text-muted-foreground mt-3 text-sm">
              연결하면 이 서버의 tools, resources, prompts를 보고 각각 테스트할 수 있습니다.
            </p>
          )}
          <Button type="button" variant="outline" className="mt-4 md:hidden" onClick={onOpenSettings}>
            서버 설정
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Tabs defaultValue="tools" className="min-h-0 flex-1 gap-0">
      <div className="flex items-center justify-between gap-3 overflow-x-auto border-b px-4 py-2">
        <TabsList>
          <TabsTrigger value="tools">Tools {catalog.tools.length}</TabsTrigger>
          <TabsTrigger value="resources">Resources {catalog.resources.length}</TabsTrigger>
          <TabsTrigger value="prompts">Prompts {catalog.prompts.length}</TabsTrigger>
        </TabsList>
        <p className="text-muted-foreground hidden truncate text-xs sm:block">{server.statusMessage}</p>
      </div>
      <TabsContent value="tools" keepMounted className="flex min-h-0 flex-col">
        <ToolPanel tools={catalog.tools} onCall={onCall} />
      </TabsContent>
      <TabsContent value="resources" keepMounted className="flex min-h-0 flex-col">
        <ResourcePanel resources={catalog.resources} onCall={onCall} />
      </TabsContent>
      <TabsContent value="prompts" keepMounted className="flex min-h-0 flex-col">
        <PromptPanel prompts={catalog.prompts} onCall={onCall} />
      </TabsContent>
    </Tabs>
  );
}
