# Contributing

Thanks for helping improve **zotrace**. This guide is for anyone opening issues, proposing behavior changes, or submitting pull requests.

---

## Principles

| Principle | What it means here |
|-----------|-------------------|
| **Small diffs** | One logical change per PR; no drive-by refactors. |
| **Tests for behavior** | Parser and analytics changes should include or update **Vitest** coverage. |
| **Docs follow code** | If behavior or flags change, update **README.md** and, when relevant, **ARCHITECTURE.md**. |
| ** semver awareness** | Breaking CLI output or public exports → **major**; additive features → **minor**; fixes → **patch**. |

---

## Getting started

### Prerequisites

- **Node.js** ≥ **18.18** (see `package.json` → `engines`)
- **npm** (lockfile: `package-lock.json`)

### Clone and install

```bash
git clone https://github.com/Akum65358Blaise/logpulse.git
cd logpulse
npm ci
```

### Daily commands

| Command | Purpose |
|---------|---------|
| `npm run build` | Compile TypeScript → `dist/` |
| `npm test` | Run Vitest once |
| `npm run test:watch` | Vitest watch mode |
| `npm run lint` | ESLint on `src/` |
| `npm run typecheck` | `tsc --noEmit` |

### Run the CLI from source

```bash
npm run build
node dist/cli/index.js --help
node dist/cli/index.js analyze examples/sample.log
```

---

## Project layout

```
src/
  analytics/     # Rolling windows, engine, batch snapshot
  cli/           # Commander entry, Ink watch UI
  formats/       # Log-format adapters (Pino, Winston, …)
  io/            # File resolution, line streaming
  parser/        # parseLogLine orchestration
  report/        # HTML report + time bucketing
  util/          # Shared helpers (e.g. --since parsing)
  index.ts       # Public library exports
```

High-level design notes live in **[ARCHITECTURE.md](./ARCHITECTURE.md)**.

---

## Making changes

### Adding or adjusting a log format

1. Implement `tryParseX(obj)` (or line parser for text) under `src/formats/`.
2. Register it in `src/parser/parse-line.ts` in the correct **precedence** order.
3. Add tests in `src/parser/parse-line.test.ts` (or a dedicated `*.test.ts`).
4. Document the shape in **README.md** (“Supported shapes”) if user-visible.

### Changing analytics

1. Prefer extending **`AnalyticsEngine`** with clear, named helpers.
2. If **`AnalyticsSnapshot`** JSON changes, treat it as a **breaking** change for `analyze` consumers unless you add optional fields only.
3. Update **ARCHITECTURE.md** if time semantics or caps change.

### CLI flags

1. Use **Commander** in `src/cli/index.ts`; keep flags consistent across `analyze` / `watch` / `report` where it makes sense.
2. Update **README.md** command sections and examples.

---

## Tests

- Framework: **Vitest** (`vitest.config.ts`).
- Test files: `src/**/*.test.ts`.
- Run **`npm test`** before pushing; CI runs the same.

When fixing a bug, add a test that **fails without** the fix when possible.

---

## Pull request checklist

- [ ] `npm run lint` passes  
- [ ] `npm run build` passes  
- [ ] `npm test` passes  
- [ ] README / ARCHITECTURE updated if behavior or public API changed  
- [ ] Commit messages are clear (see below)

---

## Commit messages

We follow **Conventional Commits** style when practical:

| Prefix | Use for |
|--------|---------|
| `feat:` | New user-visible behavior |
| `fix:` | Bug fixes |
| `docs:` | Documentation only |
| `chore:` | Tooling, CI, deps without feature change |
| `refactor:` | Internal change, same behavior |

Examples:

```text
feat(parser): support XYZ log shape
fix(watch): skip empty stdin lines
docs: clarify --format json behavior
```

---

## CI and releases

- **CI** (`.github/workflows/ci.yml`): runs on pushes and PRs to `main` / `master` — lint, build, test on Node 18, 20, 22.
- **Release** (`.github/workflows/release.yml`): runs when a **GitHub Release is published**; publishes to **npm** if `NPM_TOKEN` is configured and the tag matches `package.json` version.

Maintainers: keep **tag** (`v0.2.0`) and **`version`** (`0.2.0`) in sync before publishing a release.

---

## Code style

- **TypeScript strict** mode; prefer explicit types on public exports.
- Match existing **import** style (`.js` extensions in ESM imports from `src/`).
- Avoid new dependencies unless they clearly reduce complexity or risk.

---

## Questions

Open a **GitHub issue** with:

- What you tried  
- What you expected  
- What happened (include a **redacted** sample log line if relevant)

---

*Authored by **Akum Blaise Acha** — Senior DevOps & Platform Engineer.*
