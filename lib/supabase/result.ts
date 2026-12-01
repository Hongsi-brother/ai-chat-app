import { ApiError } from "@/lib/chat/errors";

type QueryError = { code?: string } | null;

export function throwIfDbError(scope: string, error: QueryError, message: string): void {
  if (!error) return;
  console.error(`[${scope}]`, error.code ?? "unknown");
  throw new ApiError(502, "upstream_error", message);
}
