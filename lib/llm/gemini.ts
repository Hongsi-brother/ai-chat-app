import { ApiError, fromUpstreamStatus } from "@/lib/chat/errors";
import type { ChatTurn } from "@/lib/chat/types";
import { isRecord } from "@/lib/is-record";

const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export type GeminiPart =
  | { text: string }
  | { functionCall: { name: string; args: Record<string, unknown>; id?: string } }
  | { functionResponse: { name: string; response: Record<string, unknown>; id?: string } };

export type GeminiContent = {
  role: "user" | "model";
  parts: GeminiPart[];
};

export type GeminiDeclaration = {
  name: string;
  description: string;
  parameters: {
    type: "OBJECT";
    properties?: Record<string, unknown>;
    required?: string[];
  };
};

export type GeminiCall = {
  name: string;
  args: Record<string, unknown>;
  id?: string;
};

const TOOL_GUIDANCE =
  "사용자의 요청에 도구가 필요하면 제공된 함수를 호출하세요. 함수 결과를 받은 뒤에는 그 결과를 근거로 최종 답을 작성하세요.";

type StreamState = {
  visible: boolean;
};

export function toContents(messages: ChatTurn[]): GeminiContent[] {
  const turns = messages.filter((message) => message.content.trim().length > 0);
  while (turns[0]?.role === "assistant") turns.shift();

  const contents: GeminiContent[] = [];
  for (const turn of turns) {
    const role = turn.role === "assistant" ? "model" : "user";
    const previous = contents[contents.length - 1];
    const previousText = previous?.parts[0];
    if (previous && previous.role === role && previousText && "text" in previousText) {
      previousText.text += `\n\n${turn.content}`;
      continue;
    }
    contents.push({ role, parts: [{ text: turn.content }] });
  }
  return contents;
}

function statusFromGeminiError(error: Record<string, unknown>): number {
  if (typeof error.code === "number") return error.code;
  if (error.status === "UNAUTHENTICATED") return 401;
  if (error.status === "PERMISSION_DENIED") return 403;
  if (error.status === "RESOURCE_EXHAUSTED") return 429;
  return 502;
}

function isThought(value: Record<string, unknown>): boolean {
  return (
    value.thought === true ||
    value.type === "thought" ||
    value.type === "thought_summary" ||
    value.type === "thought_signature"
  );
}

function collectText(node: Record<string, unknown>): string {
  if (isThought(node)) return "";
  if (typeof node.text === "string") return node.text;

  const parts = Array.isArray(node.parts)
    ? node.parts
    : Array.isArray(node.content)
      ? node.content
      : null;
  if (!parts) return "";

  let text = "";
  for (const part of parts) {
    if (!isRecord(part) || isThought(part)) continue;
    if (typeof part.text === "string") text += part.text;
  }
  return text;
}

function nodeOf(payload: Record<string, unknown>): Record<string, unknown> | null {
  if (isRecord(payload.content)) return payload.content;
  if (isRecord(payload.step)) return payload.step;
  return null;
}

function isBlocked(payload: Record<string, unknown>): boolean {
  if (!isRecord(payload.promptFeedback)) return false;
  const reason = payload.promptFeedback.blockReason;
  return typeof reason === "string" && reason.length > 0 && reason !== "BLOCK_REASON_UNSPECIFIED";
}

function callsFromNode(node: Record<string, unknown>): GeminiCall[] {
  if (!Array.isArray(node.parts)) return [];
  const calls: GeminiCall[] = [];
  for (const part of node.parts) {
    if (!isRecord(part) || part.thought === true || !isRecord(part.functionCall)) continue;
    const { name, args, id } = part.functionCall;
    if (typeof name !== "string" || !name.trim()) continue;
    calls.push({
      name,
      args: isRecord(args) ? args : {},
      ...(typeof id === "string" && id ? { id } : {}),
    });
  }
  return calls;
}

function noteCalls(found: GeminiCall[], calls: GeminiCall[]) {
  if (found.length === 0) return;
  const start = calls.length - found.length;
  const sameTail = start >= 0 && found.every((call, index) => calls[start + index]?.name === call.name);
  if (sameTail) {
    for (let index = 0; index < found.length; index += 1) calls[start + index] = found[index];
    return;
  }
  calls.push(...found);
}

function textsFromPayload(event: string, payload: unknown, state: StreamState, calls: GeminiCall[]): string {
  if (!isRecord(payload)) return "";

  const eventType = typeof payload.event_type === "string" ? payload.event_type : event;
  if (payload.error || eventType === "error" || event === "error") {
    const error = isRecord(payload.error) ? payload.error : payload;
    throw fromUpstreamStatus(statusFromGeminiError(error));
  }

  if (eventType === "content.start" || eventType === "step.start") {
    const node = nodeOf(payload);
    state.visible = node ? !isThought(node) && (node.type === "text" || node.type === "model_output") : false;
    return state.visible && node ? collectText(node) : "";
  }

  if (eventType === "content.delta" || eventType === "step.delta") {
    if (!isRecord(payload.delta) || isThought(payload.delta)) return "";
    const { delta } = payload;
    if (typeof delta.text !== "string") return "";
    if (delta.type === "text" || (delta.type === undefined && state.visible)) return delta.text;
    return "";
  }

  if (
    eventType === "content.stop" ||
    eventType === "step.stop" ||
    eventType === "done" ||
    eventType === "interaction.completed"
  ) {
    return "";
  }

  let text = "";
  if (Array.isArray(payload.candidates)) {
    for (const candidate of payload.candidates) {
      if (!isRecord(candidate) || !isRecord(candidate.content)) continue;
      text += collectText(candidate.content);
      noteCalls(callsFromNode(candidate.content), calls);
    }
  }

  if (!text && isBlocked(payload)) {
    throw new ApiError(400, "bad_request", "이 요청에는 답변할 수 없습니다.");
  }
  return text;
}

function textFromBlock(block: string, state: StreamState, calls: GeminiCall[]): string {
  let event = "";
  const dataLines: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0) return "";

  let text = "";
  for (const raw of dataLines) {
    if (raw === "[DONE]") continue;
    try {
      text += textsFromPayload(event, JSON.parse(raw) as unknown, state, calls);
    } catch (error) {
      if (error instanceof ApiError) throw error;
    }
  }
  return text;
}

function takeBlocks(buffer: string, flush: boolean): { blocks: string[]; rest: string } {
  const parts = buffer.split(/\r?\n\r?\n/);
  const rest = flush ? "" : (parts.pop() ?? "");
  return { blocks: parts.filter((part) => part.trim().length > 0), rest };
}

const RETRY_DELAYS_MS = [500, 1500];

type GeminiFailure = {
  daily: boolean;
  retryMs: number;
  limit: string;
};

async function readGeminiFailure(response: Response): Promise<GeminiFailure> {
  const raw = await response.text().catch(() => "");
  let message = "";
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && isRecord(parsed.error) && typeof parsed.error.message === "string") {
      message = parsed.error.message;
    }
  } catch {
    message = "";
  }
  const retry = /retry in ([0-9.]+)s/i.exec(message);
  const limit = /limit:\s*(\d+)/i.exec(message);
  const header = Number(response.headers.get("retry-after"));
  return {
    daily: /per day|daily|free_tier_requests/i.test(message),
    retryMs: retry ? Math.ceil(Number(retry[1]) * 1000) : Number.isFinite(header) ? header * 1000 : 0,
    limit: limit?.[1] ?? "",
  };
}

function dailyQuotaError(model: string, limit: string): ApiError {
  const quota = limit ? `(${limit}회)` : "";
  return new ApiError(
    429,
    "rate_limited",
    `${model}의 무료 일일 요청 한도${quota}를 모두 썼습니다. 한도가 초기화된 뒤에 다시 시도하거나 다른 모델로 바꿔 주세요.`,
  );
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("The operation was aborted.", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("The operation was aborted.", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function* textsFromJson(raw: string, calls: GeminiCall[]): Generator<string> {
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return;
  }
  const state: StreamState = { visible: false };
  const items = Array.isArray(payload) ? payload : [payload];
  for (const item of items) {
    const text = textsFromPayload("", item, state, calls);
    if (text) yield text;
  }
}

export async function openGeminiContents(
  contents: GeminiContent[],
  signal: AbortSignal,
  tools: GeminiDeclaration[] = [],
): Promise<ReadableStream<Uint8Array>> {
  if (typeof window !== "undefined") {
    throw new ApiError(500, "misconfigured", "서버에 Gemini 설정이 없습니다.");
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim().replace(/^models\//, "");
  if (!apiKey || !model || !MODEL_PATTERN.test(model)) {
    throw new ApiError(500, "misconfigured", "서버에 Gemini 설정이 없습니다.");
  }

  if (contents.length === 0 || contents[0]?.role !== "user") {
    throw new ApiError(400, "bad_request", "요청 형식이 올바르지 않습니다.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
  let response: Response | null = null;

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents,
          ...(tools.length > 0
            ? {
                tools: [{ functionDeclarations: tools }],
                systemInstruction: { parts: [{ text: TOOL_GUIDANCE }] },
              }
            : {}),
        }),
        signal,
        cache: "no-store",
      });
    } catch (error) {
      if (signal.aborted || (error instanceof Error && error.name === "AbortError")) {
        throw error;
      }
      console.error("[chat] gemini request failed");
      throw new ApiError(
        502,
        "upstream_error",
        "모델 서버에 연결하지 못했습니다. 다시 시도해 주세요.",
      );
    }

    if (response.ok && response.body) return response.body;

    const failure = await readGeminiFailure(response);
    const retryLater = response.status === 503 && attempt < RETRY_DELAYS_MS.length;
    const retrySoon =
      response.status === 429 && !failure.daily && failure.retryMs > 0 && failure.retryMs <= 20_000 && attempt < 2;
    console.error("[chat] gemini status", response.status, failure.daily ? "daily" : retrySoon || retryLater ? "retry" : "final");
    if (failure.daily) throw dailyQuotaError(model, failure.limit);
    if (!retryLater && !retrySoon) break;
    await wait(retrySoon ? failure.retryMs : (RETRY_DELAYS_MS[attempt] ?? 0), signal);
  }

  throw fromUpstreamStatus(response?.status ?? 502);
}

export async function openGeminiStream(
  messages: ChatTurn[],
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  return openGeminiContents(toContents(messages), signal);
}

export type GeminiEvent = { kind: "text"; text: string } | GeminiCall;

export async function* iterateGeminiEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<GeminiEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const state: StreamState = { visible: false };
  const calls: GeminiCall[] = [];
  let buffer = "";
  let sawSse = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      if (/(^|\n)(?:data:|event:)/.test(buffer)) sawSse = true;
      const parsed = takeBlocks(buffer, false);
      buffer = parsed.rest;
      for (const block of parsed.blocks) {
        const text = textFromBlock(block, state, calls);
        if (text) yield { kind: "text", text };
      }
    }

    buffer += decoder.decode();
    if (!sawSse && buffer.trim()) {
      for (const text of textsFromJson(buffer, calls)) yield { kind: "text", text };
    } else {
      const tail = takeBlocks(buffer, true);
      for (const block of tail.blocks) {
        const text = textFromBlock(block, state, calls);
        if (text) yield { kind: "text", text };
      }
    }
    for (const call of calls) yield call;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Cancellation may already have released the reader.
    }
  }
}

export async function* iterateGeminiText(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  for await (const event of iterateGeminiEvents(body)) {
    if ("kind" in event) yield event.text;
  }
}
