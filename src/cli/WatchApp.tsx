import { useEffect, useMemo, useState } from "react";
import { Box, Text } from "ink";
import readline from "node:readline";
import { AnalyticsEngine } from "../analytics/engine.js";
import { parseLogLine } from "../parser/parse-line.js";
import type { LogFormat } from "../types.js";

export interface WatchAppProps {
  windowSec: number;
  jsonOnly?: boolean;
  format?: LogFormat;
  errorAlertThreshold?: number;
}

export function WatchApp({
  windowSec,
  jsonOnly,
  format,
  errorAlertThreshold = 0.15,
}: WatchAppProps) {
  const engine = useMemo(
    () =>
      new AnalyticsEngine({
        windowMs: windowSec * 1000,
        errorRateAlertThreshold: errorAlertThreshold,
      }),
    [windowSec, errorAlertThreshold],
  );

  const [, setTick] = useState(0);
  const [lines, setLines] = useState(0);
  const [parseFails, setParseFails] = useState(0);

  useEffect(() => {
    const rl = readline.createInterface({
      input: process.stdin,
      crlfDelay: Infinity,
    });
    rl.on("line", (line) => {
      if (!line.trim()) return;
      const r = parseLogLine(line, { jsonOnly, format });
      setLines((n) => n + 1);
      if (r.ok && r.event) {
        engine.ingest(r.event);
      } else {
        setParseFails((n) => n + 1);
      }
      setTick((t) => t + 1);
    });
    const iv = setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      clearInterval(iv);
      rl.close();
    };
  }, [engine, jsonOnly, format]);

  const snap = engine.snapshot();
  const alert = snap.errorRateAlert || snap.spikeDetected;

  return (
    <Box flexDirection="column" padding={1}>
      <Text bold color="cyan">
        zotrace watch
      </Text>
      <Text dimColor>
        lines={lines} parse_ok={lines - parseFails} window={windowSec}s
      </Text>
      <Box marginTop={1} flexDirection="column">
        <Text>
          RPS: <Text bold>{snap.rps.toFixed(2)}</Text> · requests: {snap.requestCount} ·
          errors: {snap.errorCount} ({(snap.errorRate * 100).toFixed(1)}%)
        </Text>
        <Text>
          4xx: {snap.status4xx} · 5xx: {snap.status5xx} · OOM hints: {snap.oomMentionCount}
        </Text>
        <Text>
          p50: {snap.p50Ms != null ? `${snap.p50Ms.toFixed(1)} ms` : "—"} · p95:{" "}
          {snap.p95Ms != null ? `${snap.p95Ms.toFixed(1)} ms` : "—"}
        </Text>
        {alert ? (
          <Text color="red" bold>
            ALERT: high error rate or spike detected
          </Text>
        ) : null}
      </Box>
      <Box marginTop={1} flexDirection="column">
        <Text bold>Top slow endpoints (p95)</Text>
        {snap.topSlowEndpoints.length === 0 ? (
          <Text dimColor>—</Text>
        ) : (
          snap.topSlowEndpoints.map((e) => (
            <Text key={e.path}>
              {e.path} · p95 {e.p95Ms.toFixed(1)} ms · n={e.count}
            </Text>
          ))
        )}
      </Box>
      <Box marginTop={1} flexDirection="column">
        <Text bold>Top errors</Text>
        {snap.topErrors.length === 0 ? (
          <Text dimColor>—</Text>
        ) : (
          snap.topErrors.map((e) => (
            <Text key={e.message}>
              [{e.count}] {e.message.slice(0, 72)}
              {e.message.length > 72 ? "…" : ""}
            </Text>
          ))
        )}
      </Box>
    </Box>
  );
}
