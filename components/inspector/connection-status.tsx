import type { ConnectionStatus as Status } from "@/lib/inspector/types";
import { statusLabel } from "@/lib/inspector/servers";
import { cn } from "@/lib/utils";

const tone: Record<Status, string> = {
  disconnected: "bg-muted-foreground/40",
  connecting: "bg-muted-foreground animate-pulse",
  connected: "bg-foreground",
  error: "bg-destructive",
};

export function ConnectionStatus({ status }: { status: Status }) {
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
      <span className={cn("size-1.5 rounded-full", tone[status])} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}
