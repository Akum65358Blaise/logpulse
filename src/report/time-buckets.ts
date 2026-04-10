import type { LogEvent } from "../types.js";

export interface VolumeBucket {
  label: string;
  t: number;
  requests: number;
  errors: number;
}

function eventTime(ev: LogEvent, fallback: number): number {
  return ev.timestamp?.getTime() ?? fallback;
}

function isRequestLike(ev: LogEvent): boolean {
  return (
    ev.statusCode !== undefined || (ev.method !== undefined && ev.path !== undefined)
  );
}

function isError(ev: LogEvent): boolean {
  if (ev.statusCode !== undefined && ev.statusCode >= 400) return true;
  if (ev.levelName && /error|fatal/i.test(ev.levelName)) return true;
  return false;
}

/**
 * Bucket events into fixed intervals for charting.
 */
export function bucketVolume(
  events: LogEvent[],
  bucketMs: number,
): VolumeBucket[] {
  if (events.length === 0) return [];
  const times = events.map((e, i) => eventTime(e, Date.now() + i));
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const start = Math.floor(tMin / bucketMs) * bucketMs;
  const end = Math.ceil(tMax / bucketMs) * bucketMs;
  const map = new Map<number, { requests: number; errors: number }>();
  for (let t = start; t < end; t += bucketMs) {
    map.set(t, { requests: 0, errors: 0 });
  }
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    const t = eventTime(ev, tMin + i);
    const key = Math.floor(t / bucketMs) * bucketMs;
    let b = map.get(key);
    if (!b) {
      b = { requests: 0, errors: 0 };
      map.set(key, b);
    }
    if (isRequestLike(ev)) b.requests += 1;
    if (isError(ev)) b.errors += 1;
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, v]) => ({
      t,
      requests: v.requests,
      errors: v.errors,
      label: new Date(t).toISOString(),
    }));
}
