"use client";

import { isValidElement, type ReactElement, type ReactNode } from "react";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import { dataImageSource } from "@/lib/chat/image-source";
import remarkGfm from "remark-gfm";
import { CopyCodeButton } from "@/components/chat/copy-code-button";
import { cn } from "@/lib/utils";

function visibleMarkdown(source: string): string {
  const fences = source.match(/^```/gm);
  if (!fences || fences.length % 2 === 0) return source;
  return `${source}\n\`\`\``;
}

function textFromNode(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textFromNode).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textFromNode(node.props.children);
  return "";
}

function MarkdownPre({ children }: { children?: ReactNode }) {
  const codeElement = childrenArray(children).find(isCodeElement);
  const className = codeElement?.props.className ?? "";
  const language = /language-([^\s]+)/.exec(className)?.[1] ?? "";
  const code = textFromNode(codeElement?.props.children ?? children).replace(/\n$/, "");

  return (
    <div className="bg-background overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b px-2 py-1">
        <span className="text-muted-foreground font-mono text-xs">{language || "code"}</span>
        <CopyCodeButton text={code} />
      </div>
      <pre className="overflow-x-auto p-3">
        <code className="font-mono text-xs">{code}</code>
      </pre>
    </div>
  );
}

function childrenArray(children: ReactNode): ReactNode[] {
  return Array.isArray(children) ? children : [children];
}

function isCodeElement(
  node: ReactNode,
): node is ReactElement<{ className?: string; children?: ReactNode }> {
  return isValidElement<{ className?: string; children?: ReactNode }>(node);
}

function withoutNode<T extends { node?: unknown }>({ node, ...props }: T) {
  void node;
  return props;
}

const components: Components = {
  a(props) {
    return <a {...withoutNode(props)} target="_blank" rel="noreferrer" />;
  },
  code(props) {
    const { className, ...rest } = withoutNode(props);
    if (className?.includes("language-")) {
      return <code className={className} {...rest} />;
    }
    return (
      <code
        className={cn("bg-background/80 rounded px-1 py-0.5 font-mono text-[0.85em]", className)}
        {...rest}
      />
    );
  },
  pre(props) {
    return <MarkdownPre>{withoutNode(props).children}</MarkdownPre>;
  },
  table(props) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs" {...withoutNode(props)} />
      </div>
    );
  },
  th(props) {
    return <th className="border-b px-2 py-1 font-medium" {...withoutNode(props)} />;
  },
  td(props) {
    return <td className="border-b px-2 py-1 align-top" {...withoutNode(props)} />;
  },
  img(props) {
    const { src, alt } = withoutNode(props);
    if (typeof src !== "string" || !src) return null;
    const safe = src.startsWith("data:") ? dataImageSource(src) : src;
    if (!safe) return null;
    return (
      // Data URLs cannot be fetched by the image optimizer.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={safe} alt={typeof alt === "string" ? alt : ""} className="max-h-80 max-w-full rounded-md border" />
    );
  },
};

function chatUrlTransform(url: string): string {
  return dataImageSource(url) ?? defaultUrlTransform(url);
}

export function MarkdownMessage({ content, streaming }: { content: string; streaming: boolean }) {
  return (
    <div className="min-w-0 space-y-2 break-words [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_a]:underline">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={chatUrlTransform}
        components={components}
      >
        {visibleMarkdown(content)}
      </ReactMarkdown>
      {streaming ? (
        <span
          aria-hidden="true"
          className="inline-block h-4 w-0.5 animate-pulse bg-current align-middle"
        />
      ) : null}
    </div>
  );
}
