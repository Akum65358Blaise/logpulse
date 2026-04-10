import { tryParseConsoleJson } from "../formats/console-json.js";
import { tryParseGenericJson } from "../formats/generic-json.js";
import { tryParseMorganLine } from "../formats/morgan.js";
import { tryParsePino } from "../formats/pino.js";
import { tryParseWinston } from "../formats/winston.js";
import type { LogFormat, ParseResult } from "../types.js";

export interface ParseLineOptions {
  /** When set, only that adapter runs (after JSON parse if applicable). */
  format?: LogFormat;
  /** Skip Apache/Morgan text parsing (e.g. `--format json` / Docker JSON driver). */
  jsonOnly?: boolean;
}

/**
 * Parse a single log line into a normalized {@link ParseResult}.
 * Order: explicit format hint → Morgan text → JSON with format-specific parsers → generic JSON.
 */
export function parseLogLine(rawLine: string, options: ParseLineOptions = {}): ParseResult {
  const trimmed = rawLine.replace(/\r$/, "");
  if (!trimmed) {
    return { ok: false, format: "unknown", rawLine };
  }

  const hinted = options.format;
  const jsonOnly = options.jsonOnly === true;

  if (hinted === "morgan") {
    const m = tryParseMorganLine(trimmed);
    if (m) return { ok: true, event: m, format: "morgan", rawLine: trimmed };
    return {
      ok: false,
      format: "morgan",
      rawLine: trimmed,
      event: { format: "morgan", parseNote: "morgan-regex-miss" },
    };
  }

  if (!jsonOnly) {
    const morgan = tryParseMorganLine(trimmed);
    if (morgan && !hinted) {
      return { ok: true, event: morgan, format: "morgan", rawLine: trimmed };
    }
  }

  let obj: Record<string, unknown> | undefined;
  const first = trimmed[0];
  if (first === "{" || first === "[") {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      // fall through
    }
  }

  if (!obj) {
    return { ok: false, format: "unknown", rawLine: trimmed };
  }

  const tryOrder: LogFormat[] =
    hinted && hinted !== "unknown"
      ? [hinted, "pino", "winston", "console-json", "generic-json"]
      : ["pino", "winston", "console-json", "generic-json"];

  const seen = new Set<LogFormat>();
  for (const fmt of tryOrder) {
    if (seen.has(fmt)) continue;
    seen.add(fmt);
    let ev;
    switch (fmt) {
      case "pino":
        ev = tryParsePino(obj);
        break;
      case "winston":
        ev = tryParseWinston(obj);
        break;
      case "console-json":
        ev = tryParseConsoleJson(obj);
        break;
      case "generic-json":
        ev = tryParseGenericJson(obj);
        break;
      default:
        break;
    }
    if (ev) {
      return { ok: true, event: ev, format: ev.format ?? fmt, rawLine: trimmed };
    }
  }

  return { ok: false, format: "unknown", rawLine: trimmed };
}
