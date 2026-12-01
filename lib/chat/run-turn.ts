import type { ChatTurn } from "@/lib/chat/types";
import {
  iterateGeminiEvents,
  openGeminiContents,
  toContents,
  type GeminiCall,
  type GeminiContent,
  type GeminiPart,
} from "@/lib/llm/gemini";
import { callChatTool, declarationsFor, listChatTools, type ChatTool } from "@/lib/mcp/chat-tools";

const MAX_ROUNDS = 4;

type Send = (event: string, data: unknown) => void;

export async function runChatTurn(messages: ChatTurn[], signal: AbortSignal, send: Send): Promise<void> {
  const tools = listChatTools();
  const declarations = declarationsFor(tools);
  let contents = toContents(messages);

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    if (signal.aborted) return;
    const useTools = tools.length > 0 && round < MAX_ROUNDS - 1;
    const body = await openGeminiContents(contents, signal, useTools ? declarations : []);
    const calls: GeminiCall[] = [];
    let text = "";

    for await (const event of iterateGeminiEvents(body)) {
      if (signal.aborted) return;
      if ("kind" in event) {
        text += event.text;
        send("delta", { text: event.text });
        continue;
      }
      calls.push(event);
    }

    if (calls.length === 0 || !useTools) return;

    const responses = await toolResponses(calls, tools, round, signal, send);
    if (signal.aborted) return;
    contents = [...contents, modelTurn(text, calls), { role: "user", parts: responses }];
  }
}

function modelTurn(text: string, calls: GeminiCall[]): GeminiContent {
  const parts: GeminiPart[] = [];
  if (text.trim()) parts.push({ text });
  for (const call of calls) {
    parts.push({
      functionCall: { name: call.name, args: call.args, ...(call.id ? { id: call.id } : {}) },
    });
  }
  return { role: "model", parts };
}

async function toolResponses(
  calls: GeminiCall[],
  tools: ChatTool[],
  round: number,
  signal: AbortSignal,
  send: Send,
): Promise<GeminiPart[]> {
  const parts: GeminiPart[] = [];
  for (let index = 0; index < calls.length; index += 1) {
    if (signal.aborted) break;
    const call = calls[index];
    const tool = tools.find((item) => item.alias === call.name);
    const id = `r${round}-${index}`;
    send("tool", {
      id,
      name: tool?.name ?? call.name,
      server: tool?.serverName ?? "",
      arguments: call.args,
    });
    const outcome = await callChatTool(call.name, call.args, tools, signal);
    send("tool_result", {
      id,
      isError: outcome.isError,
      text: outcome.preview,
      images: outcome.images ?? [],
    });
    parts.push({
      functionResponse: {
        name: call.name,
        ...(call.id ? { id: call.id } : {}),
        response: { output: outcome.modelText, isError: outcome.isError },
      },
    });
  }
  return parts;
}
