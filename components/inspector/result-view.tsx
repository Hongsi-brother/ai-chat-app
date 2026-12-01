import { Badge } from "@/components/ui/badge";
import type { CallResult, ResultPart } from "@/lib/inspector/types";

type ResultViewProps = {
  title: string;
  failed?: boolean;
  error?: string | null;
  result?: CallResult | null;
};

export function ResultView({ title, failed = false, error, result }: ResultViewProps) {
  if (!error && !result) return null;
  return (
    <section aria-live="polite" className="bg-muted/40 mt-4 rounded-lg border">
      <header className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {failed ? <Badge variant="destructive">도구 오류</Badge> : null}
      </header>
      <div className="flex flex-col gap-3 px-3 py-3">
        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}
        {result ? <ResultContent result={result} /> : null}
      </div>
    </section>
  );
}

function ResultContent({ result }: { result: CallResult }) {
  return (
    <>
      {result.parts.map((part, index) => (
        <PartView key={`part-${index}`} part={part} />
      ))}
      {result.messages.length > 0 ? (
        <ol className="flex flex-col gap-2">
          {result.messages.map((message, index) => (
            <li key={`${message.role}-${index}`} className="bg-background rounded-lg border px-3 py-2">
              <Badge variant="secondary">{message.role}</Badge>
              <div className="mt-2 flex flex-col gap-2">
                {message.parts.map((part, partIndex) => (
                  <PartView key={`${index}-${partIndex}`} part={part} />
                ))}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

function PartView({ part }: { part: ResultPart }) {
  if (part.type === "image") {
    return (
      // MCP image blocks arrive as data URLs, which the image optimizer cannot fetch.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={part.src} alt="결과 이미지" className="max-h-80 max-w-full rounded-md border" />
    );
  }
  return <pre className="overflow-x-auto font-mono text-xs whitespace-pre-wrap">{part.text}</pre>;
}
