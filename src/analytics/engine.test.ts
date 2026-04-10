import { describe, expect, it } from "vitest";
import { AnalyticsEngine } from "./engine.js";
import type { LogEvent } from "../types.js";

describe("AnalyticsEngine", () => {
  it("computes error rate and top endpoints", () => {
    const events: LogEvent[] = [
      {
        timestamp: new Date(0),
        statusCode: 200,
        path: "/a",
        durationMs: 10,
        method: "GET",
      },
      {
        timestamp: new Date(1),
        statusCode: 500,
        path: "/a",
        durationMs: 200,
        method: "GET",
        message: "boom",
      },
      {
        timestamp: new Date(2),
        statusCode: 200,
        path: "/b",
        durationMs: 5,
        method: "GET",
      },
    ];
    const snap = AnalyticsEngine.fromEvents(events, 60_000);
    expect(snap.requestCount).toBe(3);
    expect(snap.errorCount).toBeGreaterThanOrEqual(1);
    expect(snap.topSlowEndpoints.some((e) => e.path === "/a")).toBe(true);
  });
});
