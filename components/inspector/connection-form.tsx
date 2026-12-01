"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import { ConnectionStatus } from "@/components/inspector/connection-status";
import { KeyValueList } from "@/components/inspector/key-value-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { transportLabel } from "@/lib/inspector/servers";
import type { InspectorServer, TransportKind } from "@/lib/inspector/types";
import { cn } from "@/lib/utils";

type ConnectionFormProps = {
  server: InspectorServer;
  onPatch: (patch: Partial<InspectorServer>) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onDelete: () => void;
};

export function ConnectionForm({
  server,
  onPatch,
  onConnect,
  onDisconnect,
  onDelete,
}: ConnectionFormProps) {
  const baseId = useId();
  const busy = server.status === "connecting";
  const connected = server.status === "connected";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || connected) return;
    onConnect();
  }

  return (
    <form className="flex flex-col gap-4 p-3" onSubmit={submit}>
      <div className="flex items-center justify-between gap-2">
        <ConnectionStatus status={server.status} />
        {busy ? <span className="text-muted-foreground text-xs">연결하는 중…</span> : null}
      </div>
      {server.statusMessage ? (
        <p
          role={server.status === "error" ? "alert" : "status"}
          className={cn("text-xs", server.status === "error" ? "text-destructive" : "text-muted-foreground")}
        >
          {server.statusMessage}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {connected ? (
          <Button type="button" variant="outline" onClick={onDisconnect}>
            연결 해제
          </Button>
        ) : (
          <Button type="submit" disabled={busy}>
            {server.status === "error" ? "다시 시도" : "연결"}
          </Button>
        )}
        {busy ? (
          <Button type="button" variant="outline" onClick={onDisconnect}>
            취소
          </Button>
        ) : null}
        <Button type="button" variant="destructive" disabled={busy} onClick={onDelete}>
          삭제
        </Button>
      </div>

      <Field label="이름" htmlFor={`${baseId}-name`}>
        <Input
          id={`${baseId}-name`}
          value={server.name}
          disabled={busy}
          onChange={(event) => onPatch({ name: event.target.value })}
        />
      </Field>

      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="text-sm font-medium">전송 방식</legend>
        <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1">
          {(["stdio", "streamable-http"] as const).map((transport) => (
            <TransportButton
              key={transport}
              transport={transport}
              pressed={server.transport === transport}
              onSelect={() => onPatch({ transport })}
            />
          ))}
        </div>
        <p className="text-muted-foreground text-xs">
          {server.transport === "stdio"
            ? "로컬 프로세스를 표준 입출력으로 띄웁니다."
            : "Streamable HTTP 엔드포인트로 연결합니다."}
        </p>
      </fieldset>

      {server.transport === "stdio" ? (
        <>
          <Field label="명령" htmlFor={`${baseId}-command`} hint="예: npx">
            <Input
              id={`${baseId}-command`}
              className="font-mono"
              value={server.command}
              disabled={busy}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => onPatch({ command: event.target.value })}
            />
          </Field>
          <Field label="인수" htmlFor={`${baseId}-args`} hint="한 줄에 인수 하나">
            <Textarea
              id={`${baseId}-args`}
              className="max-h-28 min-h-16 font-mono"
              value={server.argsText}
              disabled={busy}
              spellCheck={false}
              placeholder={"-y\n@modelcontextprotocol/server-everything"}
              onChange={(event) => onPatch({ argsText: event.target.value })}
            />
          </Field>
          <Field label="작업 디렉터리" htmlFor={`${baseId}-cwd`} hint="비워 두면 기본 경로를 사용합니다.">
            <Input
              id={`${baseId}-cwd`}
              className="font-mono"
              value={server.cwd}
              disabled={busy}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => onPatch({ cwd: event.target.value })}
            />
          </Field>
          <KeyValueList
            label="환경 변수"
            items={server.env}
            keyPlaceholder="KEY"
            valuePlaceholder="value"
            disabled={busy}
            onChange={(env) => onPatch({ env })}
          />
        </>
      ) : (
        <>
          <Field label="URL" htmlFor={`${baseId}-url`} hint="예: http://127.0.0.1:3001/mcp">
            <Input
              id={`${baseId}-url`}
              className="font-mono"
              value={server.url}
              disabled={busy}
              spellCheck={false}
              autoComplete="off"
              inputMode="url"
              placeholder="http://127.0.0.1:3001/mcp"
              onChange={(event) => onPatch({ url: event.target.value })}
            />
          </Field>
          <KeyValueList
            label="헤더"
            hint="인증 값은 이 화면에만 있습니다. 내보내면 파일에 포함됩니다."
            items={server.headers}
            keyPlaceholder="Authorization"
            valuePlaceholder="Bearer …"
            disabled={busy}
            onChange={(headers) => onPatch({ headers })}
          />
        </>
      )}
    </form>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}

function TransportButton({
  transport,
  pressed,
  onSelect,
}: {
  transport: TransportKind;
  pressed: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "h-7 rounded-md text-sm",
        pressed ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
      )}
      aria-pressed={pressed}
      onClick={onSelect}
    >
      {transportLabel(transport)}
    </button>
  );
}
