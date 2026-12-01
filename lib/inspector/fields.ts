import type { FieldValue, JsonSchema, PromptPreview } from "@/lib/inspector/types";

const TEMPLATE_TOKEN = /\{(\+?)([A-Za-z0-9_]+)\}/g;

export function promptInputSchema(prompt: PromptPreview): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];
  for (const argument of prompt.arguments) {
    properties[argument.name] = {
      type: "string",
      description: argument.description,
      enum: argument.enum,
    };
    if (argument.required) required.push(argument.name);
  }
  return { type: "object", properties, required };
}

export function readFields(
  schema: JsonSchema,
  values: Record<string, FieldValue>,
): { value: Record<string, unknown>; errors: Record<string, string> } {
  const properties = schema.properties ?? {};
  const required = new Set(schema.required ?? []);
  const value: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const [name, field] of Object.entries(properties)) {
    const raw = values[name];
    if (field.type === "boolean") {
      if (raw === true || required.has(name)) value[name] = raw === true;
      continue;
    }
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!text) {
      if (required.has(name)) errors[name] = "필수 값입니다.";
      continue;
    }
    if (field.type === "integer" || field.type === "number") {
      const parsed = Number(text);
      const integer = field.type === "integer";
      if (!Number.isFinite(parsed) || (integer && !Number.isInteger(parsed))) {
        errors[name] = integer ? "정수를 입력하세요." : "숫자를 입력하세요.";
        continue;
      }
      value[name] = parsed;
      continue;
    }
    if (field.enum && !field.enum.includes(text)) {
      errors[name] = "목록에 있는 값을 선택하세요.";
      continue;
    }
    value[name] = text;
  }

  return { value, errors };
}

export function templateVariables(template: string): string[] {
  const names: string[] = [];
  for (const match of template.matchAll(TEMPLATE_TOKEN)) {
    const name = match[2];
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

export function expandTemplate(template: string, values: Record<string, string>): string {
  return template.replace(TEMPLATE_TOKEN, (token, plus: string, name: string) => {
    const value = values[name] ?? "";
    if (!value) return token;
    return plus ? value : encodeURIComponent(value);
  });
}

