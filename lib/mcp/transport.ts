import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const WINDOWS_BATCH = new Set(["npx", "npm", "pnpm", "yarn"]);

export type StdioConfig = {
  command: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string>;
};

export type HttpConfig = {
  url: string;
  headers?: Record<string, string>;
};

export function openStdioTransport(config: StdioConfig): StdioClientTransport {
  const command = resolveCommand(config.command, config.args);
  return new StdioClientTransport({
    command: command.command,
    args: command.args,
    cwd: config.cwd,
    env: config.env ? { ...getDefaultEnvironment(), ...config.env } : undefined,
  });
}

export function openHttpTransport(config: HttpConfig): StreamableHTTPClientTransport {
  return new StreamableHTTPClientTransport(new URL(config.url), {
    requestInit: config.headers ? { headers: config.headers } : undefined,
  });
}

function resolveCommand(command: string, args: string[]): { command: string; args: string[] } {
  if (process.platform !== "win32") return { command, args };
  const base = command.trim().toLowerCase();
  const batch = WINDOWS_BATCH.has(base) || base.endsWith(".cmd") || base.endsWith(".bat");
  if (!batch) return { command, args };
  return {
    command: "cmd.exe",
    args: ["/d", "/s", "/c", [command, ...args].map(quoteCmd).join(" ")],
  };
}

function quoteCmd(value: string): string {
  if (value.length === 0) return '""';
  if (!/[\s"&|<>^]/.test(value)) return value;
  return `"${value.replaceAll('"', '""')}"`;
}
