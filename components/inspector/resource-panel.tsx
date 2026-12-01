"use client";

import { useEffect, useRef, useState } from "react";
import { CatalogLayout } from "@/components/inspector/catalog-layout";
import { ResultView } from "@/components/inspector/result-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { expandTemplate, templateVariables } from "@/lib/inspector/fields";
import type { CallRequest, CallResult, ResourcePreview } from "@/lib/inspector/types";
import { cn } from "@/lib/utils";

type ResourcePanelProps = {
  resources: ResourcePreview[];
  onCall: (request: CallRequest, signal: AbortSignal) => Promise<CallResult>;
};

export function ResourcePanel({ resources, onCall }: ResourcePanelProps) {
  const [selectedKey, setSelectedKey] = useState(resourceKey(resources[0], 0));
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<CallResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const selectedIndex = resources.findIndex((item, index) => resourceKey(item, index) === selectedKey);
  const resource = selectedIndex >= 0 ? resources[selectedIndex] : null;
  const variables = resource?.template ? templateVariables(resource.uri) : [];

  useEffect(() => () => controller.current?.abort(), []);

  function select(key: string) {
    setSelectedKey(key);
    setValues({});
    setErrors({});
    setResult(null);
    setError(null);
    setReading(false);
  }

  async function read() {
    if (!resource || reading) return;
    const nextErrors: Record<string, string> = {};
    for (const name of variables) {
      if (!values[name]?.trim()) nextErrors[name] = "값을 입력하세요.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setResult(null);
      return;
    }
    const uri = resource.template ? expandTemplate(resource.uri, values) : resource.uri;
    controller.current?.abort();
    const nextController = new AbortController();
    controller.current = nextController;
    setReading(true);
    setError(null);
    setResult(null);
    try {
      const next = await onCall({ kind: "resource", uri }, nextController.signal);
      setResult(next);
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") return;
      setError(caught instanceof Error ? caught.message : "MCP 서버 요청에 실패했습니다.");
    } finally {
      setReading(false);
    }
  }

  return (
    <CatalogLayout
      label="Resources"
      list={
        resources.length === 0 ? (
          <p className="text-muted-foreground px-2 py-1 text-sm">리소스가 없습니다.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {resources.map((item, index) => {
              const key = resourceKey(item, index);
              const selected = key === selectedKey;
              return (
                <li key={key}>
                  <button
                    type="button"
                    className={cn(
                      "w-full rounded-lg px-2.5 py-2 text-left",
                      selected ? "bg-muted" : "hover:bg-muted/60",
                    )}
                    aria-current={selected ? "true" : undefined}
                    onClick={() => select(key)}
                  >
                    <span className="block truncate text-sm font-medium">{item.name}</span>
                    <span className="text-muted-foreground block truncate font-mono text-xs">{item.uri}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )
      }
    >
      {resource ? (
        <article aria-busy={reading}>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold">{resource.name}</h3>
            {resource.template ? <Badge variant="outline">템플릿</Badge> : null}
          </div>
          <p className="mt-2 font-mono text-xs break-all">{resource.uri}</p>
          {resource.mimeType ? (
            <div className="mt-2">
              <Badge variant="secondary">{resource.mimeType}</Badge>
            </div>
          ) : null}
          <p className="text-muted-foreground mt-3 text-sm">{resource.description}</p>
          {variables.length > 0 ? (
            <div className="mt-4 flex flex-col gap-3">
              {variables.map((name) => {
                const fieldId = `resource-${selectedKey}-${name}`;
                return (
                  <div key={name} className="flex flex-col gap-1.5">
                    <Label htmlFor={fieldId}>{name}</Label>
                    <Input
                      id={fieldId}
                      value={values[name] ?? ""}
                      disabled={reading}
                      aria-invalid={errors[name] ? true : undefined}
                      aria-describedby={errors[name] ? `${fieldId}-error` : undefined}
                      onChange={(event) =>
                        setValues((current) => ({ ...current, [name]: event.target.value }))
                      }
                    />
                    {errors[name] ? (
                      <p id={`${fieldId}-error`} className="text-destructive text-xs">
                        {errors[name]}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
          <Button type="button" className="mt-4" disabled={reading} onClick={() => void read()}>
            {reading ? "읽는 중…" : "읽기"}
          </Button>
          <ResultView title="내용" error={error} result={result} />
        </article>
      ) : (
        <p className="text-muted-foreground text-sm">리소스를 선택하세요.</p>
      )}
    </CatalogLayout>
  );
}

function resourceKey(resource: ResourcePreview | undefined, index: number): string {
  if (!resource) return "";
  return `${index}:${resource.template ? "template" : "resource"}:${resource.uri}`;
}
