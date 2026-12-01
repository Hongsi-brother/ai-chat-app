import { connection } from "next/server";
import { ApiError } from "@/lib/chat/errors";
import { isAbort, jsonError, parseSessionConfig, toApiError } from "@/lib/mcp/http";
import { listSessions, openSession } from "@/lib/mcp/sessions";

export const maxDuration = 120;

const PRIVATE_JSON = { "Cache-Control": "no-store" };

export async function GET(): Promise<Response> {
  await connection();
  return Response.json({ sessions: listSessions() }, { headers: PRIVATE_JSON });
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  const parsed = parseSessionConfig(body);
  if (!parsed) {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  try {
    const opened = await openSession(parsed.id, parsed.name, parsed.config, request.signal);
    if (request.signal.aborted) {
      await opened.release();
      return new Response(null, { status: 204 });
    }
    return Response.json(
      { sessionId: parsed.id, server: opened.server, catalog: opened.catalog },
      { headers: PRIVATE_JSON },
    );
  } catch (error) {
    if (isAbort(error) || request.signal.aborted) {
      return new Response(null, { status: 204 });
    }
    console.error("[inspector] connect failed", error instanceof Error ? error.name : "Error");
    return jsonError(toApiError(error));
  }
}
