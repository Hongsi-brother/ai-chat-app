"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { KeyValue } from "@/lib/inspector/types";

type KeyValueListProps = {
  label: string;
  hint?: string;
  items: KeyValue[];
  keyPlaceholder: string;
  valuePlaceholder: string;
  disabled?: boolean;
  onChange: (items: KeyValue[]) => void;
};

export function KeyValueList({
  label,
  hint,
  items,
  keyPlaceholder,
  valuePlaceholder,
  disabled = false,
  onChange,
}: KeyValueListProps) {
  function update(id: string, patch: Partial<Pick<KeyValue, "key" | "value">>) {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="text-sm font-medium">{label}</legend>
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
      {items.length === 0 ? (
        <p className="text-muted-foreground text-xs">항목이 없습니다.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-1.5">
              <Label className="sr-only" htmlFor={`${item.id}-key`}>
                이름
              </Label>
              <Input
                id={`${item.id}-key`}
                value={item.key}
                placeholder={keyPlaceholder}
                disabled={disabled}
                onChange={(event) => update(item.id, { key: event.target.value })}
              />
              <Label className="sr-only" htmlFor={`${item.id}-value`}>
                값
              </Label>
              <Input
                id={`${item.id}-value`}
                value={item.value}
                placeholder={valuePlaceholder}
                disabled={disabled}
                onChange={(event) => update(item.id, { value: event.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${item.key || "항목"} 삭제`}
                disabled={disabled}
                onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={disabled}
        onClick={() => onChange([...items, { id: crypto.randomUUID(), key: "", value: "" }])}
      >
        <Plus />
        추가
      </Button>
    </fieldset>
  );
}
