import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";
import readline from "node:readline";

export interface CollectOptions {
  /** If false, only scan one directory level for *.log files. */
  recursive?: boolean;
}

/**
 * Resolve user path arguments into a list of readable file paths.
 */
export async function resolveLogFiles(
  patterns: string[],
  options: CollectOptions = {},
): Promise<string[]> {
  const out = new Set<string>();
  for (const p of patterns) {
    const st = await stat(p).catch(() => null);
    if (st?.isDirectory()) {
      const patterns =
        options.recursive === false
          ? [path.join(p, "*.log")]
          : [
              path.join(p, "**/*.log"),
              path.join(p, "**/*.jsonl"),
              path.join(p, "**/*.txt"),
            ];
      for (const g of patterns) {
        const files = await glob(g, { nodir: true, absolute: true });
        for (const f of files) out.add(f);
      }
    } else if (st?.isFile()) {
      out.add(path.resolve(p));
    } else {
      const files = await glob(p, { nodir: true, absolute: true });
      for (const f of files) out.add(f);
    }
  }
  return [...out].sort();
}

/**
 * Async iterator over lines of multiple files (UTF-8).
 */
export async function* readLinesFromFiles(
  files: string[],
): AsyncGenerator<{ file: string; line: string; lineNo: number }> {
  for (const file of files) {
    const stream = createReadStream(file, { encoding: "utf8" });
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
    let lineNo = 0;
    for await (const line of rl) {
      lineNo += 1;
      yield { file, line, lineNo };
    }
  }
}
