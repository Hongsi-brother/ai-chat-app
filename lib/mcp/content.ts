import type { CallResult, ResultMessage, ResultPart } from "@/lib/inspector/types";

export function toolResult(result: {
  isError?: boolean;
  content?: unknown;
  structuredContent?: unknown;
}): CallResult {
  const parts = normalizeList(result.content);
  if (result.structuredContent !== undefined) {
    parts.push({ type: "json", text: JSON.stringify(result.structuredContent, null, 2) });
  }
  return { isError: result.isError === true, parts, messages: [] };
}

export function resourceResult(result: { contents: unknown }): CallResult {
  const contents = Array.isArray(result.contents) ? result.contents : [];
  return { isError: false, parts: contents.flatMap((item) => normalizeResource(item)), messages: [] };
}

export function promptResult(result: { messages?: unknown }): CallResult {
  const messages = Array.isArray(result.messages) ? result.messages.flatMap(normalizeMessage) : [];
  return { isError: false, parts: [], messages };
}

function normalizeMessage(value: unknown): ResultMessage[] {
  if (typeof value !== "object" || value === null) return [];
  const record = value as Record<string, unknown>;
  const role = record.role === "assistant" ? "assistant" : "user";
  const content = record.content;
  const parts = Array.isArray(content) ? normalizeList(content) : normalizeBlock(content);
  return [{ role, parts }];
}

function normalizeList(value: unknown): ResultPart[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => normalizeBlock(item));
}

function normalizeBlock(value: unknown): ResultPart[] {
  if (typeof value !== "object" || value === null) {
    return [{ type: "json", text: JSON.stringify(value, null, 2) }];
  }
  const record = value as Record<string, unknown>;
  if (record.type === "text" && typeof record.text === "string") {
    return [{ type: "text", text: record.text }];
  }
  if (record.type === "image" && typeof record.data === "string") {
    const mimeType = typeof record.mimeType === "string" ? record.mimeType : "application/octet-stream";
    return [{ type: "image", mimeType, src: `data:${mimeType};base64,${record.data}` }];
  }
  if (record.type === "resource") return normalizeResource(record.resource);
  if (record.type === "resource_link" && typeof record.uri === "string") {
    const name = typeof record.name === "string" ? record.name : record.uri;
    return [{ type: "text", text: `${name}\n${record.uri}` }];
  }
  if (record.type === "audio") {
    const mimeType = typeof record.mimeType === "string" ? record.mimeType : "audio";
    return [{ type: "text", text: `오디오 ${mimeType}` }];
  }
  return [{ type: "json", text: JSON.stringify(redactBinary(record), null, 2) }];
}

function normalizeResource(value: unknown): ResultPart[] {
  if (typeof value !== "object" || value === null) return [];
  const record = value as Record<string, unknown>;
  if (typeof record.text === "string") return [{ type: "text", text: record.text }];
  if (typeof record.blob !== "string") return [{ type: "json", text: JSON.stringify(record, null, 2) }];
  const mimeType = typeof record.mimeType === "string" ? record.mimeType : "application/octet-stream";
  if (mimeType.startsWith("image/")) {
    return [{ type: "image", mimeType, src: `data:${mimeType};base64,${record.blob}` }];
  }
  if (mimeType.startsWith("text/") || mimeType === "application/json") {
    return [{ type: "text", text: Buffer.from(record.blob, "base64").toString("utf8") }];
  }
  const bytes = Math.floor((record.blob.length * 3) / 4);
  return [{ type: "text", text: `${mimeType} 바이너리 (${bytes}바이트)` }];
}

function redactBinary(record: Record<string, unknown>): Record<string, unknown> {
  const next = { ...record };
  if (typeof next.data === "string" && next.data.length > 120) next.data = `…${next.data.length}자`;
  if (typeof next.blob === "string" && next.blob.length > 120) next.blob = `…${next.blob.length}자`;
  return next;
}
