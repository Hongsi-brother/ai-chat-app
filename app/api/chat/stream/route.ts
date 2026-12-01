import { ApiError } from "@/lib/chat/errors";
import { parseChatTurns } from "@/lib/chat/parse-turns";
import { runChatTurn } from "@/lib/chat/run-turn";

export const maxDuration = 120;

const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  "X-Accel-Buffering": "no",
  "X-Content-Type-Options": "nosniff",
};

function jsonError(error: ApiError): Response {
  return Response.json(error.toBody(), {
    status: error.status,
    headers: { "Cache-Control": "no-store" },
  });
}

function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  const messages = parseChatTurns(body);
  if (!messages) {
    return jsonError(new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다."));
  }

  const encoder = new TextEncoder();
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  request.signal.addEventListener("abort", onAbort);

  const stream = new ReadableStream<Uint8Array>({
    async start(streamController) {
      const send = (event: string, data: unknown) => {
        streamController.enqueue(encoder.encode(sse(event, data)));
      };
      try {
        await runChatTurn(messages, controller.signal, send);
        if (controller.signal.aborted) {
          streamController.close();
          return;
        }
        send("done", {});
        streamController.close();
      } catch (error) {
        if (isAbort(error) || controller.signal.aborted) {
          streamController.close();
          return;
        }
        const apiError =
          error instanceof ApiError
            ? error
            : new ApiError(502, "upstream_error", "응답 스트림이 중단되었습니다. 다시 시도해 주세요.");
        console.error("[chat] stream failed", apiError.code);
        send("error", apiError.toBody());
        streamController.close();
      } finally {
        request.signal.removeEventListener("abort", onAbort);
      }
    },
    cancel() {
      controller.abort();
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
