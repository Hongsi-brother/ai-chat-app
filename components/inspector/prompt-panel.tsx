"use client";

import { useEffect, useRef, useState } from "react";
import { CatalogLayout } from "@/components/inspector/catalog-layout";
import { ResultView } from "@/components/inspector/result-view";
import { SchemaFields } from "@/components/inspector/schema-fields";
import { Button } from "@/components/ui/button";
import { promptInputSchema, readFields } from "@/lib/inspector/fields";
import type { CallRequest, CallResult, FieldValue, PromptPreview } from "@/lib/inspector/types";
import { cn } from "@/lib/utils";

type PromptPanelProps = {
  prompts: PromptPreview[];
  onCall: (request: CallRequest, signal: AbortSignal) => Promise<CallResult>;
};

export function PromptPanel({ prompts, onCall }: PromptPanelProps) {
  const [selectedName, setSelectedName] = useState(prompts[0]?.name ?? "");
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<CallResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const prompt = prompts.find((item) => item.name === selectedName) ?? null;

  useEffect(() => () => controller.current?.abort(), []);

  function select(name: string) {
    setSelectedName(name);
    setValues({});
    setErrors({});
    setResult(null);
    setError(null);
    setRunning(false);
  }

  async function load() {
    if (!prompt || running) return;
    const parsed = readFields(promptInputSchema(prompt), values);
    setErrors(parsed.errors);
    if (Object.keys(parsed.errors).length > 0) {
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
        { kind: "prompt", name: prompt.name, arguments: stringArguments(parsed.value) },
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
      label="Prompts"
      list={
        prompts.length === 0 ? (
          <p className="text-muted-foreground px-2 py-1 text-sm">프롬프트가 없습니다.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {prompts.map((item) => {
              const selected = item.name === prompt?.name;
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
      {prompt ? (
        <article aria-busy={running}>
          <h3 className="font-mono text-base font-semibold">{prompt.name}</h3>
          <p className="text-muted-foreground mt-1 text-sm">{prompt.description}</p>
          <form
            className="mt-4 flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void load();
            }}
          >
            <SchemaFields
              idPrefix={`prompt-${prompt.name}`}
              schema={promptInputSchema(prompt)}
              values={values}
              errors={errors}
              disabled={running}
              onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
            />
            <Button type="submit" className="self-start" disabled={running}>
              {running ? "가져오는 중…" : "프롬프트 가져오기"}
            </Button>
          </form>
          <ResultView title="메시지" error={error} result={result} />
        </article>
      ) : (
        <p className="text-muted-foreground text-sm">프롬프트를 선택하세요.</p>
      )}
    </CatalogLayout>
  );
}

function stringArguments(value: Record<string, unknown>): Record<string, string> {
  const args: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") args[key] = entry;
  }
  return args;
}
