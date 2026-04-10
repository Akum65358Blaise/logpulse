import { describe, expect, it } from "vitest";
import { parseLogLine } from "./parse-line.js";

describe("parseLogLine", () => {
  it("parses Pino HTTP log", () => {
    const line = JSON.stringify({
      level: 30,
      time: 1_700_000_000_000,
      msg: "request completed",
      req: { method: "GET", url: "/api/users?x=1" },
      res: { statusCode: 200 },
      responseTime: 42.5,
    });
    const r = parseLogLine(line);
    expect(r.ok).toBe(true);
    expect(r.event?.path).toBe("/api/users");
    expect(r.event?.statusCode).toBe(200);
    expect(r.event?.durationMs).toBe(42.5);
  });

  it("parses Morgan combined line", () => {
    const line = `::1 - - [15/Jan/2025:10:00:00 +0000] "GET /health HTTP/1.1" 200 12`;
    const r = parseLogLine(line);
    expect(r.ok).toBe(true);
    expect(r.format).toBe("morgan");
    expect(r.event?.statusCode).toBe(200);
    expect(r.event?.path).toBe("/health");
  });

  it("skips Morgan when jsonOnly", () => {
    const line = `::1 - - [15/Jan/2025:10:00:00 +0000] "GET /x HTTP/1.1" 200 1`;
    const r = parseLogLine(line, { jsonOnly: true });
    expect(r.ok).toBe(false);
  });

  it("parses generic JSON status", () => {
    const line = JSON.stringify({
      message: "nope",
      statusCode: 503,
    });
    const r = parseLogLine(line);
    expect(r.ok).toBe(true);
    expect(r.event?.statusCode).toBe(503);
  });
});
