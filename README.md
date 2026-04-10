# zotrace

**Lightweight structured log analytics for Node.js** — stream JSON (or common text) logs from files, **stdin**, or process pipes and get rolling **RPS**, **error rate**, **p50/p95 latency**, **top endpoints**, and **deduplicated error messages**. No Elasticsearch cluster required.

*Author: **Akum Blaise Acha** — Senior DevOps & Platform Engineer.*

```bash
npm install -g zotrace
# or
npx zotrace analyze ./logs/app.log
```

## Why this exists

Small and mid-sized teams often run **Pino**, **Winston**, or **Morgan** and still debug production by **grep**, **jq**, and intuition. `zotrace` sits between raw files and a full observability stack: one binary, immediate answers, works over SSH.

## Commands

### `analyze` — batch summary (JSON)

Reads a file or **stdin** and prints one JSON snapshot (good for scripting).

```bash
zotrace analyze ./logs/api.log
cat combined.log | zotrace analyze
```

### `watch` — live terminal dashboard

Pipe **Docker**, **PM2**, **kubectl**, or any JSON-line producer:

```bash
docker service logs my_api --follow 2>&1 | zotrace watch --format json
pm2 logs --raw 2>&1 | zotrace watch
```

Flags:

| Flag | Meaning |
|------|---------|
| `-f, --format <name>` | Hint: `json`, `pino`, `winston`, `morgan`, `console-json`, `generic-json` |
| `--json-only` | Never treat lines as Morgan/combined Apache text (recommended for Docker’s JSON driver) |
| `-w, --window <sec>` | Rolling window length (default `60`) |
| `--error-alert <rate>` | Alert when error rate ≥ threshold in-window (default `0.15`) |

### `report` — self-contained HTML

Scans directories (`**/*.log`, `**/*.jsonl`, `**/*.txt`) or glob patterns, applies `--since`, and writes a single **offline** HTML file using **Chart.js** from a CDN (no local server).

```bash
zotrace report ./logs/ --since 24h --output report.html
```

`--since` accepts values like `30m`, `24h`, `7d`, `3600s`.

## Supported shapes

| Source | Detection |
|--------|-----------|
| **Pino** | Numeric `level`, `time`, `msg`, optional `req`/`res`, `responseTime` |
| **Winston** | `level` + `message` / `msg`, optional meta fields |
| **Morgan** combined | Apache-style line with method, path, status |
| **Generic JSON** | `statusCode`, `durationMs`, `path`, `message`, etc. |

Unknown lines are skipped; parsers are ordered to prefer the most specific match.

## Programmatic API

The package exports stable types and functions for custom tooling:

```ts
import { parseLogLine, AnalyticsEngine } from "zotrace";
```

See `src/index.ts` for the full surface.

## Development

```bash
npm install
npm run build    # emits dist/
npm test
npm run lint
node dist/cli/index.js analyze examples/sample.log
```

### Demo assets (GIFs)

Record **watch** mode with [agg](https://github.com/asciinema/agg), [terminalizer](https://github.com/faressoft/terminalizer), or a screen recorder, then embed in this README. Keep clips short (under ~15s) and use realistic JSON logs.

## Docker / Swarm

With the JSON log driver, container stdout is already JSON per line — use **`--format json`** so Morgan parsing is skipped:

```bash
docker service logs -f my_stack_api 2>&1 | zotrace watch --format json
```

For file-based logs mounted into a sidecar or jump host, use `analyze` / `report` against the mounted volume path.

## Publishing to npm

1. **Claim the name**  
   Ensure **`zotrace`** is available: [npmjs.com/package/zotrace](https://www.npmjs.com/package/zotrace). If taken, change `"name"` in `package.json`.

   Source repository: [github.com/Akum65358Blaise/logpulse](https://github.com/Akum65358Blaise/logpulse) (GitHub repo name can differ from the npm package name).

2. **Account & login**  
   Create an npm account, enable **2FA** (recommended), then locally:

   ```bash
   npm login
   ```

3. **Verify what ships**  
   The `"files"` field only publishes `dist/`, `README.md`, and `LICENSE`. Run:

   ```bash
   npm run build && npm test && npm pack --dry-run
   ```

   Confirm `dist/` contains `cli/index.js` and the shebang is present.

4. **Version & tag**  
   Follow [semver](https://semver.org/):

   ```bash
   npm version patch   # or minor / major
   git push && git push --tags
   ```

5. **Publish**

   ```bash
   npm publish --access public
   ```

   Scoped packages (`@org/zotrace`) default to restricted; `--access public` makes them installable without auth.

6. **CI publishing**  
   This repo includes [`.github/workflows/release.yml`](.github/workflows/release.yml). It runs when you **publish a GitHub Release** (not draft).

   - Bump `version` in `package.json` on `main`, merge, then create a **tag** that matches that version (e.g. `v0.2.0` for `"0.2.0"`), push the tag, and create a **Release** from that tag. The workflow checks that the tag matches `package.json`, then runs `npm publish --access public --provenance`.
   - In GitHub: **Settings → Secrets and variables → Actions** → **New repository secret** → name **`NPM_TOKEN`**, paste the token (see below).

   If `--provenance` fails for your npm account setup, remove that flag from the workflow and publish again.

### Creating **`NPM_TOKEN`** on npm

1. Sign in at [npmjs.com](https://www.npmjs.com).
2. Open **Access tokens**: click your **avatar** (top right) → **Access tokens** (or go to `https://www.npmjs.com/settings/<your-npm-username>/tokens` — replace with your username).
3. Click **Generate New Token** and pick one of:
   - **Granular access token** (recommended): give it a name, set expiry, under **Permissions** choose **Read and write** for the **`zotrace`** package (or **All packages** if this is the first publish).
   - **Classic token**: choose type **Automation** — intended for CI/CD (`npm publish` without an interactive 2FA prompt).
4. Click **Generate**, then **copy the token immediately** (npm will not show it again).
5. In GitHub: your repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret** → Name: **`NPM_TOKEN`** → paste the value → **Add secret**.

After publish, global install works with:

```bash
npm install -g zotrace
zotrace --help
```

## License

MIT — see [LICENSE](./LICENSE).
