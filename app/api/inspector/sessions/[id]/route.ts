import { ApiError } from "@/lib/chat/errors";
import { jsonError, sessionId } from "@/lib/mcp/http";
import { closeSession } from "@/lib/mcp/sessions";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext): Promise<Response> {
  const { id } = await context.params;
  if (!sessionId(id)) {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }
  await closeSession(id);
  return new Response(null, { status: 204 });
}
