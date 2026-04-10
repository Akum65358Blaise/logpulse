/**
 * Detected or declared source format for a log line.
 */
export type LogFormat =
  | "pino"
  | "winston"
  | "morgan"
  | "console-json"
  | "generic-json"
  | "unknown";

/**
 * Normalized event extracted from arbitrary log lines.
 * All fields are optional because real logs vary widely.
 */
export interface LogEvent {
  /** Wall-clock time of the event when parseable */
  timestamp?: Date;
  /** Numeric syslog-style or library-specific level when present */
  level?: number;
  /** String level name (e.g. error, info) */
  levelName?: string;
  message?: string;
  statusCode?: number;
  method?: string;
  path?: string;
  /** Request duration in milliseconds */
  durationMs?: number;
  /** Original format hint */
  format?: LogFormat;
  /** Non-fatal parse issues */
  parseNote?: string;
}

export interface ParseResult {
  ok: boolean;
  event?: LogEvent;
  format: LogFormat;
  rawLine: string;
}

export interface RollingWindowConfig {
  /** Window length in milliseconds (e.g. 60000 for 1 minute RPS) */
  windowMs: number;
  /** Error-rate spike: current window must exceed this multiple of trailing baseline */
  spikeMultiplier?: number;
  /** Alert when error rate (0–1) exceeds this in the active window */
  errorRateAlertThreshold?: number;
}

export interface EndpointLatencySample {
  path: string;
  durationMs: number;
  timestamp: number;
}

export interface AnalyticsSnapshot {
  windowMs: number;
  windowStart: number;
  windowEnd: number;
  requestCount: number;
  rps: number;
  errorCount: number;
  errorRate: number;
  status4xx: number;
  status5xx: number;
  p50Ms?: number;
  p95Ms?: number;
  topSlowEndpoints: { path: string; p95Ms: number; count: number }[];
  topErrors: { message: string; count: number }[];
  oomMentionCount: number;
  spikeDetected: boolean;
  errorRateAlert: boolean;
}
