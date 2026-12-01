"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FieldValue, JsonSchema } from "@/lib/inspector/types";

type SchemaFieldsProps = {
  idPrefix: string;
  schema: JsonSchema;
  values: Record<string, FieldValue>;
  errors: Record<string, string>;
  disabled?: boolean;
  onChange: (name: string, value: FieldValue) => void;
};

export function SchemaFields({
  idPrefix,
  schema,
  values,
  errors,
  disabled = false,
  onChange,
}: SchemaFieldsProps) {
  const properties = schema.properties ?? {};
  const names = Object.keys(properties);
  if (names.length === 0) {
    return <p className="text-muted-foreground text-sm">이 항목은 인자가 없습니다.</p>;
  }
  const required = new Set(schema.required ?? []);

  return (
    <div className="flex flex-col gap-3">
      {names.map((name) => {
        const field = properties[name];
        if (!field) return null;
        const fieldId = `${idPrefix}-${name}`;
        const error = errors[name];
        const errorId = error ? `${fieldId}-error` : undefined;
        return (
          <div key={name} className="flex flex-col gap-1.5">
            {field.type === "boolean" ? (
              <Label htmlFor={fieldId} className="font-normal">
                <input
                  id={fieldId}
                  type="checkbox"
                  className="size-4 accent-current"
                  checked={values[name] === true}
                  disabled={disabled}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={errorId}
                  onChange={(event) => onChange(name, event.target.checked)}
                />
                <FieldName name={name} required={required.has(name)} />
              </Label>
            ) : (
              <Label htmlFor={fieldId}>
                <FieldName name={name} required={required.has(name)} />
              </Label>
            )}
            {field.type === "boolean" ? null : field.enum ? (
              <select
                id={fieldId}
                className="border-input bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3 disabled:opacity-50"
                value={typeof values[name] === "string" ? values[name] : ""}
                disabled={disabled}
                aria-invalid={error ? true : undefined}
                aria-describedby={errorId}
                onChange={(event) => onChange(name, event.target.value)}
              >
                <option value="">선택</option>
                {field.enum.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : field.type === "integer" || field.type === "number" ? (
              <Input
                id={fieldId}
                type="number"
                inputMode={field.type === "integer" ? "numeric" : "decimal"}
                step={field.type === "integer" ? 1 : "any"}
                value={typeof values[name] === "string" ? values[name] : ""}
                disabled={disabled}
                aria-invalid={error ? true : undefined}
                aria-describedby={errorId}
                onChange={(event) => onChange(name, event.target.value)}
              />
            ) : name === "code" || name === "text" ? (
              <Textarea
                id={fieldId}
                className="max-h-40 min-h-20 font-mono"
                value={typeof values[name] === "string" ? values[name] : ""}
                disabled={disabled}
                aria-invalid={error ? true : undefined}
                aria-describedby={errorId}
                onChange={(event) => onChange(name, event.target.value)}
              />
            ) : (
              <Input
                id={fieldId}
                value={typeof values[name] === "string" ? values[name] : ""}
                disabled={disabled}
                aria-invalid={error ? true : undefined}
                aria-describedby={errorId}
                onChange={(event) => onChange(name, event.target.value)}
              />
            )}
            {field.description ? (
              <p className="text-muted-foreground text-xs">{field.description}</p>
            ) : null}
            {error ? (
              <p id={errorId} className="text-destructive text-xs">
                {error}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function FieldName({ name, required }: { name: string; required: boolean }) {
  return (
    <>
      <span className="font-mono text-xs">{name}</span>
      {required ? <span className="text-destructive">필수</span> : null}
    </>
  );
}
