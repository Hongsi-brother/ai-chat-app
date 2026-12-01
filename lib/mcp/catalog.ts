import type { Client } from "@modelcontextprotocol/client";
import type { InspectorCatalog, JsonSchema, PromptPreview, ResourcePreview, ToolPreview } from "@/lib/inspector/types";

const PRIMITIVE = new Set(["string", "number", "integer", "boolean"]);

export async function readCatalog(client: Client, signal: AbortSignal): Promise<InspectorCatalog> {
  const capabilities = client.getServerCapabilities();
  const [tools, resources, templates, prompts] = await Promise.all([
    capabilities?.tools ? client.listTools(undefined, { signal }) : Promise.resolve({ tools: [] }),
    capabilities?.resources
      ? client.listResources(undefined, { signal })
      : Promise.resolve({ resources: [] }),
    capabilities?.resources
      ? client.listResourceTemplates(undefined, { signal })
      : Promise.resolve({ resourceTemplates: [] }),
    capabilities?.prompts ? client.listPrompts(undefined, { signal }) : Promise.resolve({ prompts: [] }),
  ]);

  return {
    tools: tools.tools.map(toTool),
    resources: [
      ...resources.resources.map(toResource),
      ...templates.resourceTemplates.map(toTemplate),
    ],
    prompts: prompts.prompts.map(toPrompt),
  };
}

function toTool(tool: {
  name: string;
  title?: string;
  description?: string;
  inputSchema: { properties?: Record<string, unknown>; required?: string[] };
}): ToolPreview {
  const properties: Record<string, JsonSchema> = {};
  let complex = false;
  for (const [name, raw] of Object.entries(tool.inputSchema.properties ?? {})) {
    const field = toField(raw);
    properties[name] = field.schema;
    if (field.complex) complex = true;
  }
  return {
    name: tool.name,
    description: tool.description || tool.title || "",
    inputSchema: {
      type: "object",
      properties,
      required: tool.inputSchema.required,
    },
    complex,
  };
}

function toField(raw: unknown): { schema: JsonSchema; complex: boolean } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { schema: {}, complex: true };
  }
  const record = raw as Record<string, unknown>;
  const type = typeof record.type === "string" ? record.type : undefined;
  const description = typeof record.description === "string" ? record.description : undefined;
  const enumValues = Array.isArray(record.enum) ? record.enum.filter((item) => typeof item === "string") : [];
  const nested = record.properties !== undefined || record.items !== undefined || type === "object" || type === "array";
  const primitive = type !== undefined && PRIMITIVE.has(type);
  const enumerable = enumValues.length > 0 && enumValues.length === (Array.isArray(record.enum) ? record.enum.length : 0);
  return {
    schema: { type, description, enum: enumerable ? enumValues : undefined },
    complex: nested || (!primitive && !enumerable),
  };
}

function toResource(resource: {
  uri: string;
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
}): ResourcePreview {
  return {
    uri: resource.uri,
    name: resource.title || resource.name,
    description: resource.description ?? "",
    mimeType: resource.mimeType ?? "",
    template: false,
  };
}

function toTemplate(template: {
  uriTemplate: string;
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
}): ResourcePreview {
  return {
    uri: template.uriTemplate,
    name: template.title || template.name,
    description: template.description ?? "",
    mimeType: template.mimeType ?? "",
    template: true,
  };
}

function toPrompt(prompt: {
  name: string;
  title?: string;
  description?: string;
  arguments?: { name: string; description?: string; required?: boolean }[];
}): PromptPreview {
  return {
    name: prompt.name,
    description: prompt.description || prompt.title || "",
    arguments: (prompt.arguments ?? []).map((argument) => ({
      name: argument.name,
      description: argument.description ?? "",
      required: argument.required,
    })),
  };
}
