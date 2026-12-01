import { dataImageSource } from "@/lib/chat/image-source";
import type { ToolImage } from "@/lib/chat/types";
import type { GeminiDeclaration } from "@/lib/llm/gemini";
import { toolResult } from "@/lib/mcp/content";
import { getClient, listSessions } from "@/lib/mcp/sessions";
import type { JsonSchema } from "@/lib/inspector/types";

const MAX_TOOLS = 32;
const MODEL_CHARS = 4000;
const PREVIEW_CHARS = 1500;

export type ChatTool = {
  alias: string;
  sessionId: string;
  serverName: string;
  name: string;
  description: string;
  parameters: JsonSchema;
};

export type ToolOutcome = {
  isError: boolean;
  preview: string;
  modelText: string;
  images?: ToolImage[];
};

export function listChatTools(): ChatTool[] {
  const tools: ChatTool[] = [];
  for (const session of listSessions()) {
    const serverName = session.name || session.server.name || "MCP";
    for (const tool of session.catalog.tools) {
      if (tools.length >= MAX_TOOLS) return tools;
      tools.push({
        alias: `mcp_${tools.length}`,
        sessionId: session.id,
        serverName,
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
      });
    }
  }
  return tools;
}

export function declarationsFor(tools: ChatTool[]): GeminiDeclaration[] {
  return tools.map((tool) => ({
    name: tool.alias,
    description: `${tool.serverName} / ${tool.name}. ${tool.description}`.slice(0, 1024),
    parameters: geminiParameters(tool.parameters),
  }));
}

function geminiParameters(schema: JsonSchema): GeminiDeclaration["parameters"] {
  const properties = Object.fromEntries(
    Object.entries(schema.properties ?? {}).map(([name, field]) => [name, geminiField(field)]),
  );
  return {
    type: "OBJECT",
    properties,
    ...(schema.required?.length ? { required: schema.required } : {}),
  };
}

function geminiField(schema: JsonSchema): Record<string, unknown> {
  return {
    ...(schema.type ? { type: schema.type.toUpperCase() } : {}),
    ...(schema.description ? { description: schema.description } : {}),
    ...(schema.enum?.length ? { enum: schema.enum } : {}),
  };
}

export async function callChatTool(
  alias: string,
  args: Record<string, unknown>,
  tools: ChatTool[],
  signal: AbortSignal,
): Promise<ToolOutcome> {
  const tool = tools.find((item) => item.alias === alias);
  if (!tool) return failure("도구를 찾을 수 없습니다.");
  const client = getClient(tool.sessionId);
  if (!client) return failure("연결이 없습니다. 인스펙터에서 다시 연결해 주세요.");

  try {
    const raw = await client.callTool({ name: tool.name, arguments: args }, { signal });
    const normalized = toolResult(raw);
    const images = normalized.parts.flatMap((part) => {
      if (part.type !== "image") return [];
      const src = dataImageSource(part.src);
      return src ? [{ mimeType: src.slice("data:".length, src.indexOf(";")), src }] : [];
    });
    const text = normalized.parts
      .map((part) => (part.type === "image" ? `[이미지 ${part.mimeType}]` : part.text))
      .join("\n")
      .trim();
    const body = text || (normalized.isError ? "도구가 실패했습니다." : "결과가 비어 있습니다.");
    return {
      isError: normalized.isError,
      preview: clip(body, PREVIEW_CHARS),
      modelText: clip(body, MODEL_CHARS),
      images: images.slice(0, 4),
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    const message = error instanceof Error && error.message ? error.message : "도구 실행에 실패했습니다.";
    return failure(message);
  }
}

function failure(message: string): ToolOutcome {
  return { isError: true, preview: clip(message, PREVIEW_CHARS), modelText: clip(message, MODEL_CHARS) };
}

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}
