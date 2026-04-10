import type { LogEvent, LogFormat } from "../types.js";

/** Heuristic: Pino uses numeric `level` and bigint or number `time` (epoch ms). */
export function tryParsePino(obj: Record<string, unknown>): LogEvent | undefined {
  if (typeof obj.level !== "number") return undefined;
  const hasTime = typeof obj.time === "number" || typeof obj.time === "bigint";
  const hasMsg = typeof obj.msg === "string";
  if (!hasTime && !hasMsg) return undefined;

  const ev: LogEvent = { format: "pino" as LogFormat, level: obj.level as number };

  if (typeof obj.time === "number") ev.timestamp = new Date(obj.time);
  else if (typeof obj.time === "bigint") ev.timestamp = new Date(Number(obj.time));

  if (typeof obj.msg === "string") ev.message = obj.msg;

  const req = obj.req as Record<string, unknown> | undefined;
  const res = obj.res as Record<string, unknown> | undefined;
  if (req && typeof req.method === "string") ev.method = req.method;
  if (req && typeof req.url === "string") ev.path = normalizePath(req.url);
  if (res && typeof res.statusCode === "number") ev.statusCode = res.statusCode;

  if (typeof obj.responseTime === "number") ev.durationMs = obj.responseTime;
  else if (typeof obj.duration === "number") ev.durationMs = obj.duration;

  const levelMap: Record<number, string> = {
    10: "trace",
    20: "debug",
    30: "info",
    40: "warn",
    50: "error",
    60: "fatal",
  };
  ev.levelName = levelMap[ev.level!] ?? String(ev.level);

  return ev;
}

function normalizePath(url: string): string {
  try {
    const u = new URL(url, "http://localhost");
    return u.pathname || "/";
  } catch {
    const q = url.indexOf("?");
    return q >= 0 ? url.slice(0, q) : url;
  }
}
