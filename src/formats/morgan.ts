import type { LogEvent, LogFormat } from "../types.js";

/**
 * Apache combined / common style line, e.g.:
 * ::1 - - [15/Jan/2025:10:00:00 +0000] "GET /api/users HTTP/1.1" 200 123
 */
const MORGAN_COMBINED =
  /^(?<ip>\S+)\s+\S+\s+\S+\s+\[(?<ts>[^\]]+)\]\s+"(?<method>\w+)\s+(?<url>\S+)\s+HTTP\/[\d.]+"\s+(?<status>\d{3})\s+(?<size>\d+|-)/;

export function tryParseMorganLine(line: string): LogEvent | undefined {
  const m = line.match(MORGAN_COMBINED);
  if (!m?.groups) return undefined;

  const { method, url, status, ts } = m.groups;
  const statusCode = parseInt(status, 10);
  const d = parseMorganDate(ts);
  const path = stripQuery(url);

  return {
    format: "morgan" as LogFormat,
    timestamp: d,
    method,
    path,
    statusCode,
    message: `${method} ${path} ${statusCode}`,
  };
}

function stripQuery(url: string): string {
  const q = url.indexOf("?");
  return q >= 0 ? url.slice(0, q) : url;
}

/** Morgan date: 15/Jan/2025:10:00:00 +0000 */
function parseMorganDate(s: string): Date | undefined {
  const re = /^(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})\s+([+-]\d{4})$/;
  const m = s.match(re);
  if (!m) return undefined;
  const [, dd, mon, yyyy, hh, mm, ss, tz] = m;
  const months: Record<string, number> = {
    Jan: 0,
    Feb: 1,
    Mar: 2,
    Apr: 3,
    May: 4,
    Jun: 5,
    Jul: 6,
    Aug: 7,
    Sep: 8,
    Oct: 9,
    Nov: 10,
    Dec: 11,
  };
  const mi = months[mon];
  if (mi === undefined) return undefined;
  const sign = tz[0] === "-" ? -1 : 1;
  const oh = parseInt(tz.slice(1, 3), 10);
  const om = parseInt(tz.slice(3), 10);
  const offsetMin = sign * (oh * 60 + om);
  const utc = Date.UTC(
    parseInt(yyyy, 10),
    mi,
    parseInt(dd, 10),
    parseInt(hh, 10),
    parseInt(mm, 10),
    parseInt(ss, 10),
  );
  return new Date(utc - offsetMin * 60 * 1000);
}
