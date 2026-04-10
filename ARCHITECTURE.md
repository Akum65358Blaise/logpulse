# Architecture

> **zotrace** is a line-oriented CLI and small library: ingest text lines, normalize them into **`LogEvent`**, aggregate with **rolling or batch** semantics, then render **JSON**, a **terminal UI**, or **static HTML**.

This document is the map maintainers use to reason about behavior, limits, and extension points.

---

## System context

```mermaid
flowchart LR
  subgraph sources["Log sources"]
    STDIN[stdin pipe]
    FS[files / globs]
  end

  subgraph zotrace["zotrace"]
    PARSE[parseLogLine]
    ENG[AnalyticsEngine]
    OUT[outputs]
  end

  subgraph sinks["Outputs"]
    JSON[JSON summary]
    TUI[Ink watch UI]
    HTML[HTML report]
  end

  STDIN --> PARSE
  FS --> PARSE
  PARSE --> ENG
  ENG --> OUT
  OUT --> JSON
  OUT --> TUI
  OUT --> HTML
```

**Out of scope by design:** log shipping, indexing, remote storage, authentication, multi-tenant SaaS. zotrace answers “what does this stream look like *right now* or *in this file set*?”

---

## Layer model

| Layer | Responsibility | Primary paths |
|------|----------------|---------------|
| **I/O** | Resolve paths/globs, stream UTF-8 lines | `src/io/collect-files.ts` |
| **Parse** | One line → `ParseResult` / `LogEvent` | `src/parser/parse-line.ts`, `src/formats/*` |
| **Analytics** | Windows, percentiles, rollups | `src/analytics/engine.ts`, `rolling-window.ts` |
| **Presentation** | Commander CLI, Ink, HTML template | `src/cli/*`, `src/report/*` |
| **Public API** | Stable exports for embedders | `src/index.ts` |

Dependencies point **inward**: presentation depends on analytics and parser; parser does not know about Ink or HTML.

---

## Parsing pipeline

Each non-empty line is handled independently (no multi-line log support today).

```mermaid
flowchart TD
  A[Raw line] --> B{format === morgan?}
  B -->|yes| C[Morgan regex]
  C -->|match| Z[LogEvent]
  C -->|miss| F[fail / note]

  B -->|no| D{jsonOnly?}
  D -->|no| E[Morgan try]
  E -->|match| Z
  D -->|yes| G[skip Morgan]
  E -->|no match| G

  G --> H{starts with brace?}
  H -->|no| F
  H -->|yes| I[JSON.parse]
  I -->|fail| F
  I -->|object| J[ordered format adapters]

  J --> K[pino → winston → console-json → generic-json]
  K -->|first hit| Z
  K -->|none| F
```

### Format adapters

| Adapter | Typical signal |
|---------|----------------|
| **Pino** | Numeric `level`, `time`, `msg`, optional `req` / `res`, `responseTime` |
| **Winston** | `level` + `message` / `msg`, optional meta |
| **Morgan** | Apache combined–style single line |
| **console-json** | Loose objects with `status`, `path`, etc. |
| **generic-json** | Best-effort keys: timestamps, `statusCode`, `durationMs`, … |

CLI flag **`--format json`** implies **JSON-only** parsing (skips Morgan): aligned with Docker’s JSON log driver and similar producers.

---

## Normalized event model

`LogEvent` (`src/types.ts`) is intentionally **sparse**: every field is optional because real logs disagree.

**Request-like** events (for RPS / error rate) are detected heuristically:

- `statusCode` present, **or**
- both `method` and `path` present.

**Errors** contribute to the error stream when:

- `statusCode >= 400`, **or**
- `levelName` matches `error` / `fatal` / `err` (streaming path).

Latency percentiles use **`durationMs`** when paired with **`path`**. Per-path samples are **capped** (currently 5,000 per path) to bound memory on abusive streams.

---

## Time semantics

| Mode | Timestamp used in windows | Notes |
|------|---------------------------|--------|
| **`watch`** | `LogEvent.timestamp` if set, else **ingestion wall clock** | Live pipes often lack reliable log time; wall clock keeps windows moving. |
| **`analyze` / `report` (batch)** | Same per event when building `fromEvents` | Snapshot uses **data span** for rates; single-timestamp batches use a **minimum 1s** denominator to avoid absurd RPS. |

Rolling windows are implemented as **timestamp lists** pruned by age (`TimeWindow`), not histograms—correct for “events in the last *N* ms,” with **O(n)** prune on snapshot (acceptable for CLI-scale throughput).

---

## Analytics outputs

### `analyze`

Loads all matching events (memory-bound), then `AnalyticsEngine.fromEvents()` for one **`AnalyticsSnapshot`** JSON object on stdout.

### `watch`

**stdin** + **readline**; each parsed event **`ingest()`**’d; **Ink** re-renders on a timer and on each line. Alerts combine **in-window error rate** vs threshold and a simple **spike** heuristic vs a longer baseline window.

### `report`

Resolves files, optionally filters by **`--since`**, parses to an in-memory event list, computes snapshot + **time buckets** (`bucketVolume`) for charts, emits **one self-contained HTML** file (Chart.js via CDN—**requires network** in the browser to load the chart script, not at generation time).

---

## CLI entry

| Artifact | Role |
|----------|------|
| `src/cli/index.ts` | Commander program, `bin` target after build |
| `src/cli/WatchApp.tsx` | Ink dashboard |

Version is read from **`package.json`** at runtime from the built `dist/` layout so `--version` matches publish metadata.

---

## Build & runtime

| Topic | Choice |
|-------|--------|
| Language | TypeScript **ESM** (`"type": "module"`) |
| Node | **≥ 18.18** (engines in `package.json`) |
| Output | `dist/` via `tsconfig.build.json` |
| CI | Lint, build, test on Node 18 / 20 / 22 |
| Release | GitHub **Release published** → `npm publish` with provenance (see `.github/workflows/release.yml`) |

---

## Security & trust posture (summary)

- **Input is untrusted:** log lines may contain arbitrary JSON or text; parsing uses `JSON.parse` and regex—no `eval`, no dynamic code.
- **No outbound calls** from the CLI except **user-supplied** behavior (e.g. opening generated HTML in a browser loads Chart.js from CDN).
- **Secrets** must never appear in logs you pipe through zotrace; the tool does not redact payloads.

---

## Extension points

1. **New log shape:** add `tryParse*` under `src/formats/`, wire order in `parse-line.ts`, add **Vitest** fixtures.
2. **New metric:** extend `AnalyticsEngine` / `AnalyticsSnapshot` carefully—treat as **semver** if changing JSON shape.
3. **New command:** register in `src/cli/index.ts`, keep the library surface minimal and tested.

---

## Non-goals (explicit)

- Replacing ELK, Loki, Datadog, or OpenTelemetry collectors  
- Parsing multi-line stack traces as one logical event  
- Guaranteed schema for arbitrary JSON logs (normalization is best-effort)  
- Sub-millisecond analytics at cluster-wide volume (this is a **developer / SRE shell tool**)

---

*For how to work on the repo, see [CONTRIBUTING.md](./CONTRIBUTING.md).*
