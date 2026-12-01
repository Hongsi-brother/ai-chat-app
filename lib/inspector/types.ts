export type TransportKind = "stdio" | "streamable-http";

export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "error";

export type KeyValue = {
  id: string;
  key: string;
  value: string;
};

export type InspectorServer = {
  id: string;
  name: string;
  transport: TransportKind;
  command: string;
  argsText: string;
  cwd: string;
  env: KeyValue[];
  url: string;
  headers: KeyValue[];
  status: ConnectionStatus;
  statusMessage: string;
};

export type JsonSchema = {
  type?: string;
  description?: string;
  enum?: string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
};

export type ToolPreview = {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  complex: boolean;
};

export type ResourcePreview = {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
  template: boolean;
};

export type PromptArgument = {
  name: string;
  description: string;
  required?: boolean;
  enum?: string[];
};

export type PromptPreview = {
  name: string;
  description: string;
  arguments: PromptArgument[];
};

export type InspectorCatalog = {
  tools: ToolPreview[];
  resources: ResourcePreview[];
  prompts: PromptPreview[];
};

export type ServerIdentity = {
  name: string;
  version: string;
};

export type OpenSessionResponse = {
  sessionId: string;
  server: ServerIdentity;
  catalog: InspectorCatalog;
};

export type RestoredSession = {
  id: string;
  name: string;
  transport: TransportKind;
  command: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
  url: string;
  headers: Record<string, string>;
  server: ServerIdentity;
  catalog: InspectorCatalog;
};

export type FieldValue = string | boolean;

export type ResultPart =
  | { type: "text"; text: string }
  | { type: "image"; mimeType: string; src: string }
  | { type: "json"; text: string };

export type ResultMessage = {
  role: "user" | "assistant";
  parts: ResultPart[];
};

export type CallResult = {
  isError: boolean;
  parts: ResultPart[];
  messages: ResultMessage[];
};

export type CallRequest =
  | { kind: "tool"; name: string; arguments: Record<string, unknown> }
  | { kind: "resource"; uri: string }
  | { kind: "prompt"; name: string; arguments: Record<string, string> };
