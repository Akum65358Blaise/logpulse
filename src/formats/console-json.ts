import type { LogEvent, LogFormat } from "../types.js";

/**
 * Loose JSON object often printed via console.log — look for status/method/url patterns.
 */
export function tryParseConsoleJson(obj: Record<string, unknown>): LogEvent | undefined {
  const ev: LogEvent = { format: "console-json" as LogFormat };

  if (typeof obj.message === "string") ev.message = obj.message;
  else if (typeof obj.msg === "string") ev.message = obj.msg;

  if (typeof obj.status === "number") ev.statusCode = obj.status;
  else if (typeof obj.statusCode === "number") ev.statusCode = obj.statusCode;

  if (typeof obj.method === "string") ev.method = obj.method;
  if (typeof obj.path === "string") ev.path = obj.path;
  else if (typeof obj.url === "string") ev.path = String(obj.url).split("?")[0];

  if (typeof obj.duration === "number") ev.durationMs = obj.duration;
  else if (typeof obj.durationMs === "number") ev.durationMs = obj.durationMs;

  if (typeof obj.level === "string") ev.levelName = obj.level;
  if (typeof obj.timestamp === "string" || typeof obj.timestamp === "number") {
    const d = new Date(obj.timestamp as string | number);
    if (!Number.isNaN(d.getTime())) ev.timestamp = d;
  }

  if (!ev.message && !ev.statusCode && !ev.path) return undefined;
  return ev;
}
