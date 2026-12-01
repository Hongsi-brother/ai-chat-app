import type { ToolActivity } from "@/lib/chat/types";

const STATUS_LABEL = {
  running: "실행 중",
  done: "완료",
  error: "오류",
} as const;

export function ToolCard({ tool }: { tool: ToolActivity }) {
  return (
    <section className="bg-background rounded-xl border p-3 text-xs" aria-label={`${tool.name} 도구`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium">{tool.name}</h3>
          {tool.server ? <p className="text-muted-foreground truncate">{tool.server}</p> : null}
        </div>
        <p className="text-muted-foreground shrink-0">{STATUS_LABEL[tool.status]}</p>
      </div>
      <p className="text-muted-foreground mt-3">매개변수</p>
      <pre className="mt-1 max-h-40 overflow-auto rounded-md bg-muted/60 p-2 whitespace-pre-wrap break-all">
        {tool.argumentsText || "{}"}
      </pre>
      {tool.result || tool.images?.length ? (
        <>
          <p className="text-muted-foreground mt-3">결과</p>
          {tool.images?.map((image, index) => (
            // Tool images arrive as data URLs, which the image optimizer cannot fetch.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${tool.id}-${index}`}
              src={image.src}
              alt={`${tool.name} 결과 이미지`}
              className="mt-1 max-h-80 max-w-full rounded-md border"
            />
          ))}
          {tool.result ? (
            <pre className="mt-1 max-h-40 overflow-auto rounded-md bg-muted/60 p-2 whitespace-pre-wrap break-all">
              {tool.result}
            </pre>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
