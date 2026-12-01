"use client";

import { useEffect, useRef, useState } from "react";
import { CatalogLayout } from "@/components/inspector/catalog-layout";
import { ResultView } from "@/components/inspector/result-view";
import { SchemaFields } from "@/components/inspector/schema-fields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { readFields } from "@/lib/inspector/fields";
import type { CallRequest, CallResult, FieldValue, ToolPreview } from "@/lib/inspector/types";
import { cn } from "@/lib/utils";

type ToolPanelProps = {
  tools: ToolPreview[];
  onCall: (request: CallRequest, signal: AbortSignal) => Promise<CallResult>;
};

export function ToolPanel({ tools, onCall }: ToolPanelProps) {
  const [selectedName, setSelectedName] = useState(tools[0]?.name ?? "");
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [jsonText, setJsonText] = useState("{}");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [jsonError, setJsonError] = useState("");
  const [result, setResult] = useState<CallResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const tool = tools.find((item) => item.name === selectedName) ?? null;

  useEffect(() => () => controller.current?.abort(), []);

  function select(name: string) {
    setSelectedName(name);
    setValues({});
    setJsonText("{}");
    setErrors({});
    setJsonError("");
    setResult(null);
    setError(null);
    setRunning(false);
  }

  async function run() {
    if (!tool || running) return;
    const parsed = tool.complex ? readJson(jsonText) : readFields(tool.inputSchema, values);
    if (tool.complex) {
      setJsonError("errors" in parsed ? parsed.errors.json ?? "" : "");
    } else {
      setErrors("errors" in parsed ? parsed.errors : {});
    }
    if ("errors" in parsed && Object.keys(parsed.errors).length > 0) {
      setResult(null);
      return;
    }
    controller.current?.abort();
    const nextController = new AbortController();
    controller.current = nextController;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const next = await onCall(
        { kind: "tool", name: tool.name, arguments: parsed.value },
        nextController.signal,
      );
      setResult(next);
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") return;
      setError(caught instanceof Error ? caught.message : "MCP 서버 요청에 실패했습니다.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <CatalogLayout
      label="Tools"
      list={
        tools.length === 0 ? (
          <p className="text-muted-foreground px-2 py-1 text-sm">도구가 없습니다.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {tools.map((item) => {
              const selected = item.name === tool?.name;
              return (
                <li key={item.name}>
                  <button
                    type="button"
                    className={cn(
                      "w-full rounded-lg px-2.5 py-2 text-left",
                      selected ? "bg-muted" : "hover:bg-muted/60",
                    )}
                    aria-current={selected ? "true" : undefined}
                    onClick={() => select(item.name)}
                  >
                    <span className="block truncate font-mono text-sm">{item.name}</span>
                    <span className="text-muted-foreground line-clamp-2 text-xs">{item.description}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )
      }
    >
      {tool ? (
        <article aria-busy={running}>
          <h3 className="font-mono text-base font-semibold">{tool.name}</h3>
          <p className="text-muted-foreground mt-1 text-sm">{tool.description}</p>
          <form
            className="mt-4 flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void run();
            }}
          >
            {tool.complex ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`tool-${tool.name}-json`}>인자 JSON</Label>
                <Textarea
                  id={`tool-${tool.name}-json`}
                  value={jsonText}
                  disabled={running}
                  aria-invalid={jsonError ? true : undefined}
                  aria-describedby={jsonError ? `tool-${tool.name}-json-error` : undefined}
                  className="min-h-32 font-mono text-xs"
                  onChange={(event) => setJsonText(event.target.value)}
                />
                {jsonError ? (
                  <p id={`tool-${tool.name}-json-error`} className="text-destructive text-xs">
                    {jsonError}
                  </p>
                ) : null}
              </div>
            ) : (
              <SchemaFields
                idPrefix={`tool-${tool.name}`}
                schema={tool.inputSchema}
                values={values}
                errors={errors}
                disabled={running}
                onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
              />
            )}
            <Button type="submit" className="self-start" disabled={running}>
              {running ? "실행 중…" : "실행"}
            </Button>
          </form>
          <ResultView title="결과" failed={result?.isError} error={error} result={result} />
        </article>
      ) : (
        <p className="text-muted-foreground text-sm">도구를 선택하세요.</p>
      )}
    </CatalogLayout>
  );
}

function readJson(text: string): { value: Record<string, unknown>; errors: Record<string, string> } {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return { value: {}, errors: { json: "JSON 객체를 입력하세요." } };
    }
    return { value: { ...value }, errors: {} };
  } catch {
    return { value: {}, errors: { json: "JSON 객체를 입력하세요." } };
  }
}
