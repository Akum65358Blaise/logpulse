#!/usr/bin/env node
import { createWriteStream, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { render } from "ink";
import React from "react";
import { AnalyticsEngine } from "../analytics/engine.js";
import { readLinesFromFiles, resolveLogFiles } from "../io/collect-files.js";
import { parseLogLine } from "../parser/parse-line.js";
import { buildHtmlReport } from "../report/html.js";
import { bucketVolume } from "../report/time-buckets.js";
import type { LogEvent, LogFormat } from "../types.js";
import { parseSinceDuration } from "../util/since.js";
import { WatchApp } from "./WatchApp.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const version = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8"),
).version as string;

/** When true, skip Morgan / combined-log text parsing (typical for Docker JSON logs). */
function resolveJsonOnly(formatRaw: string | undefined, flag: boolean): boolean {
  if (flag) return true;
  if (!formatRaw) return false;
  return formatRaw.toLowerCase() === "json";
}

function mapFormat(s: string | undefined): LogFormat | undefined {
  if (!s) return undefined;
  const v = s.toLowerCase();
  if (v === "json") return undefined;
  const allowed: LogFormat[] = [
    "pino",
    "winston",
    "morgan",
    "console-json",
    "generic-json",
  ];
  if (allowed.includes(v as LogFormat)) return v as LogFormat;
  throw new Error(`Unknown format: ${s}`);
}

async function ingestStreams(
  format: LogFormat | undefined,
  jsonOnly: boolean,
): Promise<LogEvent[]> {
  const events: LogEvent[] = [];
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    const r = parseLogLine(line, { format, jsonOnly });
    if (r.ok && r.event) events.push(r.event);
  }
  return events;
}

async function ingestFilePath(
  filePath: string,
  format: LogFormat | undefined,
  jsonOnly: boolean,
): Promise<LogEvent[]> {
  const events: LogEvent[] = [];
  for await (const { line } of readLinesFromFiles([filePath])) {
    const r = parseLogLine(line, { format, jsonOnly });
    if (r.ok && r.event) events.push(r.event);
  }
  return events;
}

const program = new Command();
program.name("zotrace").description("Structured log analytics for Node.js streams.").version(version);

program
  .command("analyze")
  .description("Parse logs from a file or stdin and print a JSON summary")
  .argument("[input]", "Log file path, or omit / use - for stdin", "-")
  .option("-f, --format <name>", "Hint: json|pino|winston|morgan|console-json|generic-json")
  .option("--json-only", "Do not try Morgan/Apache text parsing", false)
  .action(async (input: string, opts: { format?: string; jsonOnly?: boolean }) => {
    const format = mapFormat(opts.format);
    const jsonOnly = resolveJsonOnly(opts.format, opts.jsonOnly === true);
    const events =
      !input || input === "-"
        ? await ingestStreams(format, jsonOnly)
        : await ingestFilePath(input, format, jsonOnly);
    const snap = AnalyticsEngine.fromEvents(events, 60_000);
    process.stdout.write(`${JSON.stringify(snap, null, 2)}\n`);
  });

program
  .command("watch")
  .description("Real-time terminal dashboard (stdin)")
  .option("-f, --format <name>", "Hint: json|pino|winston|...")
  .option("--json-only", "Skip Morgan text lines", false)
  .option("-w, --window <sec>", "Rolling window size", "60")
  .option("--error-alert <rate>", "Alert threshold 0–1", "0.15")
  .action(async (opts: { format?: string; jsonOnly?: boolean; window?: string; errorAlert?: string }) => {
    const format = mapFormat(opts.format);
    const jsonOnly = resolveJsonOnly(opts.format, opts.jsonOnly === true);
    const windowSec = parseInt(opts.window ?? "60", 10) || 60;
    const errorAlertThreshold = parseFloat(opts.errorAlert ?? "0.15");
    const { waitUntilExit } = render(
      React.createElement(WatchApp, {
        windowSec,
        jsonOnly,
        format,
        errorAlertThreshold,
      }),
    );
    await waitUntilExit();
  });

program
  .command("report")
  .description("Generate a self-contained HTML report from log files")
  .argument("<paths...>", "Files and/or directories (globs allowed)")
  .option("-s, --since <duration>", "Only events newer than duration, e.g. 24h, 7d")
  .option("-o, --output <file>", "Output path", "report.html")
  .option("-f, --format <name>", "Parse hint")
  .option("--json-only", "Skip Morgan parsing", false)
  .action(
    async (
      paths: string[],
      opts: { since?: string; output?: string; format?: string; jsonOnly?: boolean },
    ) => {
      const format = mapFormat(opts.format);
      const jsonOnly = resolveJsonOnly(opts.format, opts.jsonOnly === true);
      const files = await resolveLogFiles(paths);
      if (files.length === 0) {
        process.stderr.write("zotrace: no log files matched.\n");
        process.exitCode = 1;
        return;
      }
      const sinceMs = opts.since ? parseSinceDuration(opts.since) : undefined;
      if (opts.since && sinceMs === undefined) {
        process.stderr.write("zotrace: invalid --since value.\n");
        process.exitCode = 1;
        return;
      }
      const cutoff = sinceMs !== undefined ? Date.now() - sinceMs : undefined;
      const events: LogEvent[] = [];
      for await (const { line } of readLinesFromFiles(files)) {
        const r = parseLogLine(line, { format, jsonOnly });
        if (!r.ok || !r.event) continue;
        const t = r.event.timestamp?.getTime();
        if (cutoff !== undefined && t !== undefined && t < cutoff) continue;
        events.push(r.event);
      }
      const windowMs = 60_000;
      const snap = AnalyticsEngine.fromEvents(events, windowMs);
      const span = Math.max(1, snap.windowEnd - snap.windowStart);
      const bucketMs = Math.min(3_600_000, Math.max(60_000, Math.ceil(span / 120)));
      const buckets = bucketVolume(events, bucketMs);
      const html = buildHtmlReport({
        title: "zotrace report",
        generatedAt: new Date().toISOString(),
        snapshot: snap,
        buckets,
      });
      const out = opts.output ?? "report.html";
      await new Promise<void>((resolve, reject) => {
        const s = createWriteStream(out, { encoding: "utf8" });
        s.on("error", reject);
        s.on("finish", () => resolve());
        s.end(html);
      });
      process.stderr.write(`Wrote ${out} (${events.length} events)\n`);
    },
  );

program.parseAsync(process.argv).catch((e: unknown) => {
  process.stderr.write(`zotrace: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
});
