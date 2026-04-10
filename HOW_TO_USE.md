# How to use zotrace

This guide is written for **developers** and **DevOps / platform engineers** who already deal with logs every day but may not have read the rest of the repository yet. It takes a bit of time on purpose: the **problem**, the **idea behind the tool**, the **value**, and **concrete ways to use it**—in plain English.

---

## Who this is for

- **Application developers** who run Node services and emit structured logs (often JSON) with tools like **Pino**, **Winston**, or text access logs from **Morgan**.
- **DevOps and platform engineers** who SSH into hosts, tail files, follow **Docker** or **PM2** output, and need quick answers during incidents or deploys—not another week-long observability project.

If you have ever stared at a wall of JSON lines and thought, “I just need to know if errors spiked and which route is slow,” you are in the right place.

---

## The problem that motivated this tool

Modern Node apps are encouraged to log **one JSON object per line**. That is excellent for machines, but humans still need to answer simple questions:

- How many requests are we seeing, roughly, over the last minute?
- What share of them are **errors** (4xx / 5xx or logged errors)?
- Which **paths or endpoints** show up most, and which ones are **slow** (for example, a rough p95 latency)?
- Are we seeing the **same error message** over and over, or many different ones?
- During an incident, is there any hint of **memory pressure** (OOM-style messages) in the text?

Today, teams often do one of the following:

1. **Grep and count by hand** — works until the file is huge or the question is slightly harder than “count 500”.
2. **Pipe through `jq`** — very powerful, but every question becomes a new one-liner you have to think through under stress.
3. **Spin up a full stack** (ELK, OpenSearch, Datadog, and so on) — great when you have budget, time, and someone to run it. Many small and mid-sized teams do not have that ready on day one, or they have it for production but still debug a single VM or a staging box over SSH.

There is a **gap** between “raw logs on disk or in a pipe” and “full observability platform.” **zotrace** is meant to sit in that gap: **one install**, **no server**, **immediate** summaries from files or streams.

---

## What zotrace is (in one breath)

**zotrace** is a **command-line tool** (and a small **library** you can import in Node) that:

1. **Reads log lines** — from a **file**, a **folder** of logs, or **stdin** (so anything you can pipe into it counts).
2. **Recognizes common shapes** — especially **JSON** logs typical of the Node ecosystem, plus common **Apache-style** access lines.
3. **Aggregates** — rolling windows for live mode, or full-file stats for batch mode.
4. **Shows results** — as **JSON** (good for scripts), a **live terminal dashboard**, or a **single HTML file** with simple charts.

It does **not** store your logs in a database. It does **not** replace your company-wide monitoring product. It **does** give you **fast, local, repeatable** answers when you are closest to the logs.

---

## The solution, explained simply

Think of three **modes**:

| Mode | When you use it | What you get |
|------|-----------------|--------------|
| **analyze** | “I have a file (or stdin) and I want **one summary**.” | JSON on stdout: counts, error rate, latency hints, top slow routes, frequent errors. Easy to pipe to other tools or save. |
| **watch** | “I have a **live stream** (Docker, PM2, `tail -f`, anything that prints lines).” | A **terminal dashboard** that updates: requests in a time window, error rate, alerts when things look bad, top slow endpoints, top error messages. |
| **report** | “I want to **share** something with someone who prefers a browser, or attach a file to a ticket.” | One **HTML file** with charts (loads Chart.js from a CDN when you open it in a browser). |

Under the hood, each line is turned into a **normalized event** (fields like path, status code, duration, message—when the parser can see them). Then **zotrace** counts and sorts. You do not configure schemas up front for the common cases; it tries sensible defaults for typical Node logs.

---

## Benefits and value

- **Speed to insight** — Seconds from install to first answer, without standing up infrastructure.
- **Works where you already are** — Laptop, bastion host, CI runner, any environment with Node and your log file or pipe.
- **Low ceremony** — No agents, no indexers, no retention policies to argue about for this tool itself.
- **Script-friendly** — `analyze` outputs JSON; you can plug it into alerts, dashboards you already have, or `jq`.
- **Human-friendly** — `watch` for live ops; `report` for stakeholders who want a file they can open.
- **Fits real workflows** — Pipe **Docker** logs, **PM2** output, or files from **Kubernetes** (`kubectl logs`) the same way: **text in, summary out**.

The value is not “replace Datadog.” The value is **reduce time spent guessing** when logs are already there but nobody has turned them into **numbers** yet.

---

## How developers can leverage zotrace

**Local development**

- After a stress run or a flaky integration test, dump logs to a file and run **`zotrace analyze`** to see whether errors cluster on one route or one message.
- Compare **before/after** refactors by saving two log files and comparing two JSON summaries (even a visual diff in your editor helps).

**Application shape**

- If you use **Pino** or **Winston** with structured fields (`statusCode`, `responseTime`, `req.url`, and so on), **zotrace** can surface latency and errors without you writing custom scripts for every question.

**In the codebase**

- Install **zotrace** as a **dependency** or **devDependency** and use **`parseLogLine`** and **`AnalyticsEngine`** in Node scripts or server routes (see the **Next.js example** under `examples/nextjs-devops-demo`). Useful for internal admin tools or CI checks (“fail build if error rate in fixture logs exceeds X”—you supply the policy).

---

## How DevOps and platform engineers can leverage zotrace

**During incidents**

- SSH to a box, **tail** or **download** a log slice, run **`analyze`** for a snapshot, or **`watch`** if you can stream logs live.
- For **Docker** with **JSON-file** or **json** log driver output, pipe **`docker logs`** (or **`docker service logs`**) into **`zotrace watch`** and use **`--format json`** so the tool does not treat lines as old-style Apache text.

**After deploys**

- Quick sanity check: did **5xx** or **error rate** jump compared to a file you saved last week? Same command, two files, compare JSON.

**Runbooks and tickets**

- Generate **`zotrace report`** on a directory of logs with **`--since 24h`** (or similar), attach **`report.html`** to Jira/Linear/Slack. No server; the HTML is a single artifact (charts need the browser to load Chart.js from the CDN).

**Platform consistency**

- Document one or two **standard commands** in your internal wiki: “For Node JSON logs, use `zotrace analyze` / `watch --format json`.” Reduces everyone inventing their own `grep` pipelines.

---

## Install

**Global** (typical for ops who want `zotrace` on PATH):

```bash
npm install -g zotrace
zotrace --help
```

**Per project** (typical for developers):

```bash
npm install --save-dev zotrace
npx zotrace --help
```

**One-off** without installing:

```bash
npx zotrace analyze ./logs/app.log
```

---

## Step-by-step: your first useful commands

### 1. Analyze a file (batch summary)

You have a file where **each line** is JSON (or try it on mixed logs; unknown lines are skipped).

```bash
zotrace analyze ./path/to/your.log
```

**Stdin** (omit the path or use `-`):

```bash
cat ./path/to/your.log | zotrace analyze
```

You get **one JSON object** with things like request counts, error counts, error rate, top slow endpoints, and top error messages. Point your eyes at it, or pipe to **`jq`** for a single field.

### 2. Watch a live stream

Anything that prints **one log line per row** can be piped in:

```bash
docker service logs my_service --follow 2>&1 | zotrace watch --format json
```

Why **`--format json`** here? Many container setups log **JSON per line**. That flag tells **zotrace** not to try “Apache combined” text parsing on those lines.

Tune the rolling window (default 60 seconds):

```bash
... | zotrace watch --format json --window 120
```

Tune when “high error rate” flashes (default 0.15 = 15%):

```bash
... | zotrace watch --format json --error-alert 0.25
```

### 3. Build an HTML report from a folder

Point at a **directory**; **zotrace** looks for common extensions (`*.log`, `*.jsonl`, `*.txt` under subfolders).

```bash
zotrace report ./logs --since 24h --output incident-2026-04-10.html
```

**`--since`** understands **`30m`**, **`24h`**, **`7d`**, **`3600s`**, and similar.

Open the file in a browser. The first time, your browser may need network access to load **Chart.js** from the CDN.

### 4. Hint the log format (optional)

If you know the ecosystem:

```bash
zotrace analyze ./app.log --format pino
```

For “JSON lines from Docker / generic JSON” without Morgan parsing:

```bash
zotrace watch --format json
```

(`json` here means: treat input as JSON lines, skip Apache-style line parsing.)

---

## Mental model (so you are not surprised)

- **One line at a time** — Multi-line stack traces as a single “event” are not merged today; each physical line is handled alone.
- **Timestamps** — If a log line includes a time, **zotrace** prefers it for windows; otherwise it may use **wall clock** when you ingest the line (especially in **watch**). That matches “what just flew past my terminal.”
- **“Request-like”** — A line counts toward request-style stats if it has a **status code**, or both **method** and **path**, so partial logs still contribute when they carry enough signal.
- **Not a security scanner** — Log content is **untrusted**; do not paste secrets into shared reports without redacting.

---

## What zotrace is not

- Not a **log shipper** (it does not replace Fluent Bit, Vector, or your cloud logging agent).
- Not a **long-term store** or **search engine** for terabytes of history.
- Not a guarantee that every possible JSON log in the world parses perfectly—**best-effort** normalization for common Node patterns.

---

## Example project in this repository

There is a small **Next.js** demo under **`examples/nextjs-devops-demo`** that installs **zotrace from npm** and wires **npm scripts** for **analyze**, **report**, **watch**, and a sample **API route** that imports the library. Use it as a template for “how we use this in a real repo.”

---

## Where to read next

| Document | Contents |
|----------|----------|
| [README.md](./README.md) | Command flags table, supported log shapes, quick reference |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | How parsing and analytics fit together (for maintainers and the curious) |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | How to build and change the project |

---

*Written for operators and builders who want logs to answer questions—not create more busywork.*

*— **Akum Blaise Acha**, Senior DevOps & Platform Engineer*
