import { ApiError } from "@/lib/chat/errors";
import { promptResult, resourceResult, toolResult } from "@/lib/mcp/content";
import { isAbort, jsonError, parseCallRequest, sessionId, toApiError } from "@/lib/mcp/http";
import { getClient } from "@/lib/mcp/sessions";
import type { CallRequest } from "@/lib/inspector/types";
import type { Client } from "@modelcontextprotocol/client";

export const maxDuration = 60;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const { id } = await context.params;
  if (!sessionId(id)) {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  const call = parseCallRequest(body);
  if (!call) {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  const client = getClient(id);
  if (!client) {
    return jsonError(new ApiError(400, "bad_request", "연결이 없습니다. 다시 연결해 주세요."));
  }

  try {
    const result = await runCall(client, call, request.signal);
    if (request.signal.aborted) return new Response(null, { status: 204 });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isAbort(error) || request.signal.aborted) return new Response(null, { status: 204 });
    console.error("[inspector] call failed", error instanceof Error ? error.name : "Error");
    return jsonError(toApiError(error));
  }
}

function runCall(client: Client, call: CallRequest, signal: AbortSignal) {
  if (call.kind === "tool") {
    return client
      .callTool({ name: call.name, arguments: call.arguments }, { signal })
      .then(toolResult);
  }
  if (call.kind === "resource") {
    return client.readResource({ uri: call.uri }, { signal }).then(resourceResult);
  }
  return client
    .getPrompt({ name: call.name, arguments: call.arguments }, { signal })
    .then(promptResult);
}
