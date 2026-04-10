/**
 * Parse `--since` values like `24h`, `7d`, `30m`, `3600s`.
 * Returns milliseconds duration (positive).
 */
export function parseSinceDuration(input: string): number | undefined {
  const s = input.trim().toLowerCase();
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(ms|s|sec|secs|m|min|mins|h|hr|hrs|d|day|days)?$/);
  if (!m) return undefined;
  const n = parseFloat(m[1]!);
  const unit = m[2] ?? "s";
  if (Number.isNaN(n) || n < 0) return undefined;
  switch (unit) {
    case "ms":
      return n;
    case "s":
    case "sec":
    case "secs":
      return n * 1000;
    case "m":
    case "min":
    case "mins":
      return n * 60 * 1000;
    case "h":
    case "hr":
    case "hrs":
      return n * 60 * 60 * 1000;
    case "d":
    case "day":
    case "days":
      return n * 24 * 60 * 60 * 1000;
    default:
      return undefined;
  }
}
