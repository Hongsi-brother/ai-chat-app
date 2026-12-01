import { ApiError } from "@/lib/chat/errors";
import type { SessionConfig } from "@/lib/mcp/sessions";
import type { CallRequest } from "@/lib/inspector/types";

const SESSION_ID = /^[A-Za-z0-9_-]{1,80}$/;

export function jsonError(error: ApiError): Response {
  return Response.json(error.toBody(), {
    status: error.status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const raw = error instanceof Error ? error.message : "";
  const message = raw.replace(/\s+/g, " ").trim().slice(0, 300);
  return new ApiError(502, "upstream_error", message || "MCP 서버 요청에 실패했습니다.");
}

export function sessionId(value: string): string | null {
  return SESSION_ID.test(value) ? value : null;
}

export function parseSessionConfig(
  body: unknown,
): { id: string; name: string; config: SessionConfig } | null {
  if (!isRecord(body)) return null;
  const id = typeof body.id === "string" ? sessionId(body.id) : null;
  if (!id) return null;
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  if (body.transport === "stdio") {
    if (typeof body.command !== "string" || !body.command.trim()) return null;
    const args = readStrings(body.args);
    const env = readStringRecord(body.env);
    const cwd = typeof body.cwd === "string" ? body.cwd.trim() : "";
    if (!args || !env) return null;
    return {
      id,
      name,
      config: {
        transport: "stdio",
        command: body.command.trim(),
        args,
        cwd: cwd || undefined,
        env: Object.keys(env).length > 0 ? env : undefined,
      },
    };
  }
  if (body.transport === "streamable-http") {
    if (typeof body.url !== "string" || !body.url.trim()) return null;
    const headers = readStringRecord(body.headers);
    if (!headers) return null;
    return {
      id,
      name,
      config: {
        transport: "streamable-http",
        url: body.url.trim(),
        headers: Object.keys(headers).length > 0 ? headers : undefined,
      },
    };
  }
  return null;
}

export function parseCallRequest(body: unknown): CallRequest | null {
  if (!isRecord(body)) return null;
  if (body.kind === "tool" && typeof body.name === "string" && body.name.trim()) {
    const args = readArguments(body.arguments);
    if (!args) return null;
    return { kind: "tool", name: body.name, arguments: args };
  }
  if (body.kind === "resource" && typeof body.uri === "string" && body.uri.trim()) {
    return { kind: "resource", uri: body.uri };
  }
  if (body.kind === "prompt" && typeof body.name === "string" && body.name.trim()) {
    const args = readStringRecord(body.arguments);
    if (!args) return null;
    return { kind: "prompt", name: body.name, arguments: args };
  }
  return null;
}

function readArguments(value: unknown): Record<string, unknown> | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;
  return value;
}

function readStrings(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return null;
  return value;
}

function readStringRecord(value: unknown): Record<string, string> | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;
  const record: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!key.trim() || typeof entry !== "string") return null;
    record[key] = entry;
  }
  return record;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
