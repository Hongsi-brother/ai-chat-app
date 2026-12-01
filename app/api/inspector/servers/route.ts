import { connection } from "next/server";
import { ApiError } from "@/lib/chat/errors";
import { parseStoredServers } from "@/lib/inspector/server-record";
import { loadMcpServers, saveMcpServers } from "@/lib/inspector/servers-db";
import { jsonError } from "@/lib/mcp/http";
import { isRecord } from "@/lib/is-record";

const PRIVATE_JSON = { "Cache-Control": "no-store" };

export async function GET(): Promise<Response> {
  await connection();
  try {
    const servers = await loadMcpServers();
    return Response.json({ servers }, { headers: PRIVATE_JSON });
  } catch (error) {
    return jsonError(asApiError(error, "MCP 서버를 불러오지 못했습니다."));
  }
}

export async function PUT(request: Request): Promise<Response> {
  await connection();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }
  if (!isRecord(body)) {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }
  const servers = parseStoredServers(body.servers);
  if (!servers) {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  try {
    await saveMcpServers(servers);
  } catch (error) {
    return jsonError(asApiError(error, "MCP 서버를 저장하지 못했습니다."));
  }
  return new Response(null, { status: 204, headers: PRIVATE_JSON });
}

function asApiError(error: unknown, message: string): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(502, "upstream_error", message);
}
