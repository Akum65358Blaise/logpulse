import { describe, expect, it } from "vitest";
import { parseSinceDuration } from "./since.js";

describe("parseSinceDuration", () => {
  it("parses hours and days", () => {
    expect(parseSinceDuration("24h")).toBe(24 * 3600 * 1000);
    expect(parseSinceDuration("1d")).toBe(24 * 3600 * 1000);
    expect(parseSinceDuration("30m")).toBe(30 * 60 * 1000);
  });

  it("returns undefined for garbage", () => {
    expect(parseSinceDuration("")).toBeUndefined();
    expect(parseSinceDuration("wat")).toBeUndefined();
  });
});
