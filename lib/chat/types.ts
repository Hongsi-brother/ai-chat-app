import type { ApiErrorBody } from "@/lib/chat/errors";

export type ChatRole = "user" | "assistant";

export type ChatTurn = {
  role: ChatRole;
  content: string;
};

export type ToolImage = {
  mimeType: string;
  src: string;
};

export type ToolActivity = {
  id: string;
  name: string;
  server: string;
  argumentsText: string;
  status: "running" | "done" | "error";
  result?: string;
  images?: ToolImage[];
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  status: "complete" | "streaming" | "error";
  error?: ApiErrorBody;
  tools?: ToolActivity[];
};
