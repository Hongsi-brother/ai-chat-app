import { isRecord } from "@/lib/is-record";
import type { ToolImage } from "@/lib/chat/types";

const DATA_IMAGE = /^data:image\/(png|jpeg|jpg|gif|webp);base64,([a-z0-9+/=\s_-]+)$/i;
const MAX_PAYLOAD = 1_500_000;

export function dataImageSource(value: string): string | null {
  const match = DATA_IMAGE.exec(value.trim());
  if (!match) return null;
  const payload = match[2].replace(/\s+/g, "");
  if (!payload || payload.length > MAX_PAYLOAD) return null;
  const subtype = match[1].toLowerCase() === "jpg" ? "jpeg" : match[1].toLowerCase();
  return `data:image/${subtype};base64,${payload}`;
}

export function parseToolImages(value: unknown): ToolImage[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const images: ToolImage[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.src !== "string") continue;
    const src = dataImageSource(item.src);
    if (!src) continue;
    images.push({ mimeType: src.slice("data:".length, src.indexOf(";")), src });
    if (images.length >= 4) break;
  }
  return images.length > 0 ? images : undefined;
}
