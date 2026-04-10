import type { AnalyticsSnapshot } from "../types.js";
import type { VolumeBucket } from "./time-buckets.js";

export interface ReportPayload {
  title: string;
  generatedAt: string;
  snapshot: AnalyticsSnapshot;
  buckets: VolumeBucket[];
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Self-contained HTML report (Chart.js from CDN, no backend).
 */
export function buildHtmlReport(payload: ReportPayload): string {
  const { title, generatedAt, snapshot, buckets } = payload;
  const labels = buckets.map((b) => b.label);
  const reqData = buckets.map((b) => b.requests);
  const errData = buckets.map((b) => b.errors);

  const endpointRows = snapshot.topSlowEndpoints
    .map(
      (e) =>
        `<tr><td>${esc(e.path)}</td><td>${e.p95Ms.toFixed(1)}</td><td>${e.count}</td></tr>`,
    )
    .join("");

  const errorRows = snapshot.topErrors
    .map((e) => `<tr><td>${esc(e.message)}</td><td>${e.count}</td></tr>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.6/dist/chart.umd.min.js"></script>
  <style>
    :root { font-family: ui-sans-serif, system-ui, sans-serif; background: #0f1419; color: #e7e9ea; }
    body { margin: 0; padding: 24px; max-width: 1100px; margin-inline: auto; }
    h1 { font-size: 1.5rem; margin: 0 0 8px; }
    .meta { color: #8b98a5; font-size: 0.875rem; margin-bottom: 24px; }
    .grid { display: grid; gap: 20px; grid-template-columns: 1fr; }
    @media (min-width: 800px) { .grid { grid-template-columns: 1fr 1fr; } }
    .card { background: #16181c; border: 1px solid #2f3336; border-radius: 12px; padding: 16px; }
    canvas { max-height: 280px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #2f3336; }
    th { color: #8b98a5; font-weight: 600; }
    .kpis { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
    .kpi { background: #16181c; border: 1px solid #2f3336; border-radius: 8px; padding: 12px 16px; min-width: 120px; }
    .kpi span { display: block; color: #8b98a5; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi strong { font-size: 1.25rem; }
  </style>
</head>
<body>
  <h1>${esc(title)}</h1>
  <p class="meta">Generated ${esc(generatedAt)} · Window ${(snapshot.windowMs / 1000 / 60).toFixed(1)} min span</p>
  <div class="kpis">
    <div class="kpi"><span>Requests</span><strong>${snapshot.requestCount}</strong></div>
    <div class="kpi"><span>Error rate</span><strong>${(snapshot.errorRate * 100).toFixed(2)}%</strong></div>
    <div class="kpi"><span>p95 latency</span><strong>${snapshot.p95Ms != null ? snapshot.p95Ms.toFixed(1) + " ms" : "—"}</strong></div>
    <div class="kpi"><span>OOM mentions</span><strong>${snapshot.oomMentionCount}</strong></div>
  </div>
  <div class="grid">
    <div class="card"><canvas id="chartVolume"></canvas></div>
    <div class="card"><canvas id="chartErrors"></canvas></div>
  </div>
  <div class="grid" style="margin-top:20px">
    <div class="card">
      <h2 style="margin-top:0;font-size:1rem">Slowest endpoints (p95)</h2>
      <table><thead><tr><th>Path</th><th>p95 ms</th><th>Samples</th></tr></thead><tbody>${endpointRows || "<tr><td colspan='3'>No latency data</td></tr>"}</tbody></table>
    </div>
    <div class="card">
      <h2 style="margin-top:0;font-size:1rem">Top errors</h2>
      <table><thead><tr><th>Message</th><th>Count</th></tr></thead><tbody>${errorRows || "<tr><td colspan='2'>No errors</td></tr>"}</tbody></table>
    </div>
  </div>
  <script>
    const labels = ${JSON.stringify(labels)};
    const reqData = ${JSON.stringify(reqData)};
    const errData = ${JSON.stringify(errData)};
    new Chart(document.getElementById('chartVolume'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Requests / bucket', data: reqData, borderColor: '#1d9bf0', tension: 0.2, fill: false }
        ]
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: '#e7e9ea' } } },
        scales: {
          x: { ticks: { color: '#8b98a5', maxRotation: 45 }, grid: { color: '#2f3336' } },
          y: { ticks: { color: '#8b98a5' }, grid: { color: '#2f3336' }, beginAtZero: true }
        }
      }
    });
    new Chart(document.getElementById('chartErrors'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Errors / bucket', data: errData, backgroundColor: '#f4212e' }
        ]
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: '#e7e9ea' } } },
        scales: {
          x: { ticks: { color: '#8b98a5', maxRotation: 45 }, grid: { color: '#2f3336' } },
          y: { ticks: { color: '#8b98a5' }, grid: { color: '#2f3336' }, beginAtZero: true }
        }
      }
    });
  </script>
</body>
</html>`;
}
