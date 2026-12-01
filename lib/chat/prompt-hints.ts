export type PromptHint = {
  id: string;
  command: string;
  label: string;
  insert: string;
};

export const PROMPT_HINTS: PromptHint[] = [
  {
    id: "summarize",
    command: "/요약",
    label: "대화를 짧게 요약",
    insert: "지금까지의 대화를 핵심만 짧게 요약해 줘.",
  },
  {
    id: "translate",
    command: "/번역",
    label: "한국어로 번역",
    insert: "다음 내용을 자연스러운 한국어로 번역해 줘.\n",
  },
  {
    id: "explain",
    command: "/설명",
    label: "쉽게 설명",
    insert: "다음 내용을 쉽게 풀어서 설명해 줘.\n",
  },
];

export function matchPromptHints(draft: string): PromptHint[] {
  if (!draft.startsWith("/") || draft.includes("\n")) return [];
  const query = draft.trim();
  if (query === "/") return PROMPT_HINTS;
  return PROMPT_HINTS.filter((hint) => hint.command.startsWith(query));
}
