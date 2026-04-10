import type { AnalyticsSnapshot, LogEvent, RollingWindowConfig } from "../types.js";
import { TimeWindow } from "./rolling-window.js";

const OOM_RE = /\b(OOM|out of memory|ENOMEM|heap out of memory|JavaScript heap out of memory)\b/i;

function eventTimeMs(ev: LogEvent, fallback: number): number {
  if (ev.timestamp) return ev.timestamp.getTime();
  return fallback;
}

function percentile(sorted: number[], p: number): number | undefined {
  if (sorted.length === 0) return undefined;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

function errorMessageFromEvent(ev: LogEvent): string | undefined {
  if (ev.statusCode !== undefined && ev.statusCode >= 400) {
    const base = ev.message?.trim() || `HTTP ${ev.statusCode}`;
    return base.slice(0, 200);
  }
  if (ev.levelName && /error|fatal/i.test(ev.levelName) && ev.message) {
    return ev.message.trim().slice(0, 200);
  }
  return undefined;
}

/**
 * Rolling-window analytics for watch mode and streaming ingestion.
 */
export class AnalyticsEngine {
  private readonly config: Required<
    Pick<RollingWindowConfig, "windowMs" | "spikeMultiplier" | "errorRateAlertThreshold">
  >;
  private readonly requests: TimeWindow;
  private readonly errors: TimeWindow;
  private readonly baselineErrors: TimeWindow;
  private readonly recentErrorRates: number[] = [];
  private readonly endpointDurations = new Map<string, number[]>();
  private readonly errorMessages = new Map<string, number>();
  private oomMentions = 0;
  private lastNow = Date.now();
  private readonly status4xxW: TimeWindow;
  private readonly status5xxW: TimeWindow;

  constructor(config: RollingWindowConfig) {
    this.config = {
      windowMs: config.windowMs,
      spikeMultiplier: config.spikeMultiplier ?? 2.5,
      errorRateAlertThreshold: config.errorRateAlertThreshold ?? 0.15,
    };
    this.requests = new TimeWindow(this.config.windowMs);
    this.errors = new TimeWindow(this.config.windowMs);
    this.baselineErrors = new TimeWindow(this.config.windowMs * 2);
    this.status4xxW = new TimeWindow(this.config.windowMs);
    this.status5xxW = new TimeWindow(this.config.windowMs);
  }

  ingest(ev: LogEvent, now = Date.now()): void {
    this.lastNow = now;
    const t = eventTimeMs(ev, now);

    const isRequestLike =
      ev.statusCode !== undefined || (ev.method !== undefined && ev.path !== undefined);
    if (isRequestLike) {
      this.requests.add(t);
    }

    if (ev.statusCode !== undefined) {
      if (ev.statusCode >= 400) {
        this.errors.add(t);
        if (ev.statusCode >= 500) this.status5xxW.add(t);
        else this.status4xxW.add(t);
      }
    } else if (ev.levelName && /^(error|fatal|err)$/i.test(ev.levelName)) {
      this.errors.add(t);
    }

    this.baselineErrors.add(t);

    if (ev.durationMs !== undefined && ev.durationMs >= 0 && ev.path) {
      const list = this.endpointDurations.get(ev.path) ?? [];
      list.push(ev.durationMs);
      if (list.length > 5000) list.splice(0, list.length - 5000);
      this.endpointDurations.set(ev.path, list);
    }

    const errMsg = errorMessageFromEvent(ev);
    if (errMsg) {
      this.errorMessages.set(errMsg, (this.errorMessages.get(errMsg) ?? 0) + 1);
    }

    const text = `${ev.message ?? ""}`;
    if (OOM_RE.test(text)) this.oomMentions += 1;
  }

  snapshot(now = this.lastNow): AnalyticsSnapshot {
    const windowMs = this.config.windowMs;
    const windowEnd = now;
    const windowStart = now - windowMs;

    const requestCount = this.requests.count(now);
    const errorCount = this.errors.count(now);
    const errorRate = requestCount > 0 ? errorCount / requestCount : 0;

    const allDurations: number[] = [];
    for (const arr of this.endpointDurations.values()) {
      for (const d of arr) allDurations.push(d);
    }
    allDurations.sort((a, b) => a - b);
    const p50Ms = percentile(allDurations, 50);
    const p95Ms = percentile(allDurations, 95);

    const topSlowEndpoints = [...this.endpointDurations.entries()]
      .map(([path, durs]) => {
        const sorted = [...durs].sort((a, b) => a - b);
        const p95 = percentile(sorted, 95) ?? 0;
        return { path, p95Ms: p95, count: durs.length };
      })
      .sort((a, b) => b.p95Ms - a.p95Ms)
      .slice(0, 5);

    const topErrors = [...this.errorMessages.entries()]
      .map(([message, count]) => ({ message, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const rps = windowMs > 0 ? requestCount / (windowMs / 1000) : 0;

    const baselineWindowMs = windowMs * 2;
    const baselineErrorCount = this.baselineErrors.count(now);
    const baselineErrRps = baselineErrorCount / (baselineWindowMs / 1000);
    const currentErrRps = windowMs > 0 ? errorCount / (windowMs / 1000) : 0;
    const spikeDetected =
      baselineErrRps > 0 &&
      currentErrRps > baselineErrRps * this.config.spikeMultiplier &&
      errorCount >= 3;

    this.recentErrorRates.push(errorRate);
    if (this.recentErrorRates.length > 30) this.recentErrorRates.shift();

    const errorRateAlert =
      errorRate >= this.config.errorRateAlertThreshold && requestCount >= 5;

    return {
      windowMs,
      windowStart,
      windowEnd,
      requestCount,
      rps,
      errorCount,
      errorRate,
      status4xx: this.status4xxW.count(now),
      status5xx: this.status5xxW.count(now),
      p50Ms,
      p95Ms,
      topSlowEndpoints,
      topErrors,
      oomMentionCount: this.oomMentions,
      spikeDetected,
      errorRateAlert,
    };
  }

  /**
   * Build a snapshot from a full in-memory list (report / analyze), using wall-clock span for rates.
   */
  static fromEvents(events: LogEvent[], windowMs: number): AnalyticsSnapshot {
    if (events.length === 0) {
      return {
        windowMs,
        windowStart: Date.now(),
        windowEnd: Date.now(),
        requestCount: 0,
        rps: 0,
        errorCount: 0,
        errorRate: 0,
        status4xx: 0,
        status5xx: 0,
        topSlowEndpoints: [],
        topErrors: [],
        oomMentionCount: 0,
        spikeDetected: false,
        errorRateAlert: false,
      };
    }

    const engine = new AnalyticsEngine({ windowMs });
    let minT = Infinity;
    let maxT = -Infinity;
    for (const ev of events) {
      const t = eventTimeMs(ev, Date.now());
      minT = Math.min(minT, t);
      maxT = Math.max(maxT, t);
      engine.ingest(ev, t);
    }
    const dataSpanMs = Math.max(0, maxT - minT);
    const rateSpanMs = Math.max(1000, dataSpanMs || 1000);
    const snap = engine.snapshot(maxT);
    const requestCount = events.filter(
      (e) =>
        e.statusCode !== undefined || (e.method !== undefined && e.path !== undefined),
    ).length;
    const errors = events.filter(
      (e) =>
        (e.statusCode !== undefined && e.statusCode >= 400) ||
        (!!e.levelName && /error|fatal/i.test(e.levelName)),
    ).length;
    let sx = 0;
    let s5 = 0;
    for (const e of events) {
      if (e.statusCode === undefined) continue;
      if (e.statusCode >= 500) s5 += 1;
      else if (e.statusCode >= 400) sx += 1;
    }
    return {
      ...snap,
      requestCount,
      rps: requestCount / (rateSpanMs / 1000),
      errorCount: errors,
      errorRate: requestCount > 0 ? errors / requestCount : 0,
      status4xx: sx,
      status5xx: s5,
      windowStart: minT,
      windowEnd: maxT,
      windowMs: dataSpanMs > 0 ? dataSpanMs : rateSpanMs,
    };
  }
}
