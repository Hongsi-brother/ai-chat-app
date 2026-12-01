export type SseEvent = {
  event: string;
  data: unknown;
};

function parseBlock(block: string): SseEvent | null {
  let event = "message";
  const dataLines: string[] = [];

  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      event = line.slice(6).trim() || "message";
      continue;
    }
    if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }

  if (dataLines.length === 0) return null;
  const raw = dataLines.join("\n");
  try {
    return { event, data: JSON.parse(raw) as unknown };
  } catch {
    return null;
  }
}

export async function readSse(
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: SseEvent) => void,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const emit = (chunk: string, flush: boolean) => {
    const parts = chunk.split(/\r?\n\r?\n/);
    const rest = flush ? "" : (parts.pop() ?? "");
    if (!flush && parts.length === 0) return rest;
    for (const part of flush ? parts.filter((item) => item.trim()) : parts) {
      if (!part.trim()) continue;
      const parsed = parseBlock(part);
      if (parsed) onEvent(parsed);
    }
    return rest;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = emit(buffer, false) ?? "";
    }
    buffer += decoder.decode();
    emit(buffer, true);
  } finally {
    reader.releaseLock();
  }
}
