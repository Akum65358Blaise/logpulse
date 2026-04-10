/**
 * Programmatic API for building custom pipelines on top of zotrace.
 */

export { AnalyticsEngine } from "./analytics/engine.js";
export { TimeWindow } from "./analytics/rolling-window.js";
export { readLinesFromFiles, resolveLogFiles } from "./io/collect-files.js";
export { parseLogLine } from "./parser/parse-line.js";
export { buildHtmlReport } from "./report/html.js";
export { bucketVolume } from "./report/time-buckets.js";
export type {
  AnalyticsSnapshot,
  LogEvent,
  LogFormat,
  ParseResult,
  RollingWindowConfig,
} from "./types.js";
export { parseSinceDuration } from "./util/since.js";
