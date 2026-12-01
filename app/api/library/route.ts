import { connection } from "next/server";
import { ApiError } from "@/lib/chat/errors";
import { loadChatLibrary, saveChatLibrary } from "@/lib/chat/library-db";
import { parseLibraryValue } from "@/lib/chat/session-storage";
import { jsonError } from "@/lib/mcp/http";

const PRIVATE_JSON = { "Cache-Control": "no-store" };

export async function GET(): Promise<Response> {
  await connection();
  try {
    const library = await loadChatLibrary();
    return Response.json({ library }, { headers: PRIVATE_JSON });
  } catch (error) {
    return jsonError(asApiError(error, "대화를 불러오지 못했습니다."));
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

  const library = parseLibraryValue(body);
  if (!library) {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  try {
    await saveChatLibrary(library);
  } catch (error) {
    return jsonError(asApiError(error, "대화를 저장하지 못했습니다."));
  }
  return new Response(null, { status: 204, headers: PRIVATE_JSON });
}

function asApiError(error: unknown, message: string): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(502, "upstream_error", message);
}
