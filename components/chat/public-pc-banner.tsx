import { AlertTriangle } from "lucide-react";

export function PublicPcBanner() {
  return (
    <div
      role="note"
      className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>대화와 MCP 서버 설정은 서버 데이터베이스에 저장됩니다. 이 앱을 여는 브라우저마다 같은 목록이 보입니다.</p>
    </div>
  );
}
