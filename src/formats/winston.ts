import type { LogEvent, LogFormat } from "../types.js";

export function tryParseWinston(obj: Record<string, unknown>): LogEvent | undefined {
  const msg = obj.message ?? obj.msg;
  if (typeof msg !== "string") return undefined;
  if (!("level" in obj)) return undefined;

  const ev: LogEvent = {
    format: "winston" as LogFormat,
    message: msg,
  };

  if (typeof obj.level === "string") ev.levelName = obj.level;
  else if (typeof obj.level === "number") {
    ev.level = obj.level;
    ev.levelName = String(obj.level);
  }

  if (typeof obj.timestamp === "string") {
    const d = new Date(obj.timestamp);
    if (!Number.isNaN(d.getTime())) ev.timestamp = d;
  }

  const meta = (obj.meta ?? obj) as Record<string, unknown>;
  if (typeof meta.statusCode === "number") ev.statusCode = meta.statusCode;
  if (typeof meta.method === "string") ev.method = meta.method;
  if (typeof meta.path === "string") ev.path = meta.path;
  else if (typeof meta.url === "string") ev.path = meta.url as string;
  if (typeof meta.durationMs === "number") ev.durationMs = meta.durationMs;
  else if (typeof meta.responseTime === "number") ev.durationMs = meta.responseTime;

  return ev;
}
