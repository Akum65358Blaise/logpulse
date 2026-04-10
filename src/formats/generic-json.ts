import type { LogEvent, LogFormat } from "../types.js";

/**
 * Best-effort extraction from arbitrary JSON logs.
 */
export function tryParseGenericJson(obj: Record<string, unknown>): LogEvent | undefined {
  const ev: LogEvent = { format: "generic-json" as LogFormat };

  for (const key of ["@timestamp", "timestamp", "time", "ts", "date"]) {
    const v = obj[key];
    if (typeof v === "string" || typeof v === "number") {
      const d = new Date(v);
      if (!Number.isNaN(d.getTime())) {
        ev.timestamp = d;
        break;
      }
    }
  }

  const msg =
    (typeof obj.message === "string" && obj.message) ||
    (typeof obj.msg === "string" && obj.msg) ||
    (typeof obj.text === "string" && obj.text);
  if (msg) ev.message = msg;

  const sc =
    typeof obj.status === "number"
      ? obj.status
      : typeof obj.statusCode === "number"
        ? obj.statusCode
        : typeof obj.httpStatus === "number"
          ? obj.httpStatus
          : undefined;
  if (sc !== undefined) ev.statusCode = sc;

  if (typeof obj.method === "string") ev.method = obj.method;
  if (typeof obj.path === "string") ev.path = obj.path;
  else if (typeof obj.route === "string") ev.path = obj.route;

  const dur =
    typeof obj.duration === "number"
      ? obj.duration
      : typeof obj.durationMs === "number"
        ? obj.durationMs
        : typeof obj.latency === "number"
          ? obj.latency
          : typeof obj.responseTime === "number"
            ? obj.responseTime
            : undefined;
  if (dur !== undefined) ev.durationMs = dur;

  if (typeof obj.level === "string") ev.levelName = obj.level;
  else if (typeof obj.severity === "string") ev.levelName = obj.severity;

  if (!ev.message && ev.statusCode === undefined && !ev.path) return undefined;
  return ev;
}
