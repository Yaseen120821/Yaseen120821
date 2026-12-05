// Renders a branded, self-hosted GitHub stats card (dark + light).
// Usage: GITHUB_TOKEN=... node profile-stats.mjs <login> <outDir>
// Set MOCK=1 to render with generated data (for local previews).
import fs from "node:fs";
import path from "node:path";

const [login = "Yaseen120821", outDir = "dist"] = process.argv.slice(2);

const THEMES = {
  dark: { suffix: "dark", bg: "#0B0A14", surf: "#13111D", line: "#27223A", text: "#FAFAFA", muted: "#A6A1B8", dim: "#76718A", a1: "#8B5CF6", a2: "#C084FC", dot: "#FFFFFF", edge: "#C4B5FD",
    levels: ["#1A1727", "#3B2A6B", "#6D28D9", "#8B5CF6", "#C084FC"] },
  light: { suffix: "light", bg: "#FFFFFF", surf: "#FAF8FF", line: "#EAE5F7", text: "#0B0A14", muted: "#57536A", dim: "#76718A", a1: "#7C3AED", a2: "#A855F7", dot: "#000000", edge: "#7C3AED",
    levels: ["#F3F0FF", "#DDD6FE", "#A78BFA", "#7C3AED", "#5B21B6"] },
};
const F = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, 'Helvetica Neue', Arial, sans-serif";
const M = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function fetchData() {
  const query = `query($login: String!) {
    user(login: $login) {
      followers { totalCount }
      repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, first: 100) {
        totalCount
        nodes { stargazerCount languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } } }
      }
      contributionsCollection { restrictedContributionsCount contributionCalendar { totalContributions weeks { contributionDays { contributionCount date } } } }
    }
  }`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-stats" },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const json = await res.json();
  if (!json.data?.user) throw new Error("GraphQL error: " + JSON.stringify(json.errors || json));
  const u = json.data.user;
  const langs = {};
  let stars = 0;
  for (const r of u.repositories.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) {
      langs[e.node.name] ??= { size: 0, color: e.node.color || "#8B8B94" };
      langs[e.node.name].size += e.size;
    }
  }
  const cal = u.contributionsCollection.contributionCalendar;
  return {
    total: cal.totalContributions + (u.contributionsCollection.restrictedContributionsCount || 0),
    weeks: cal.weeks.map((w) => w.contributionDays.map((d) => ({ n: d.contributionCount, date: d.date }))),
    repos: u.repositories.totalCount, stars, followers: u.followers.totalCount, langs,
  };
}

function mockData() {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const weeks = []; const start = new Date(Date.now() - 52 * 7 * 864e5);
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(start.getTime() + (w * 7 + d) * 864e5).toISOString().slice(0, 10);
      const r = rnd(); days.push({ date, n: r < 0.35 ? 0 : Math.floor(r * r * (6 + w / 4)) });
    }
    weeks.push(days);
  }
  const total = weeks.flat().reduce((a, d) => a + d.n, 0);
  return { total, weeks, repos: 34, stars: 21, followers: 18,
    langs: { Python: { size: 900, color: "#3572A5" }, TypeScript: { size: 700, color: "#3178c6" }, JavaScript: { size: 520, color: "#f1e05a" },
      HTML: { size: 300, color: "#e34c26" }, Java: { size: 160, color: "#b07219" }, CSS: { size: 120, color: "#663399" }, C: { size: 40, color: "#555555" } } };
}

function streaks(weeks) {
  const days = weeks.flat().sort((a, b) => a.date.localeCompare(b.date));
  let longest = 0, run = 0;
  for (const d of days) { run = d.n > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let i = days.length - 1, current = 0;
  if (i >= 0 && days[i].n === 0) i--; // today may not have contributions yet
  for (; i >= 0 && days[i].n > 0; i--) current++;
  return { current, longest };
}

function render(d, C) {
  const W = 1200, H = 470, pad = 32;
  const { current, longest } = streaks(d.weeks);
  const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${o.mono ? M : F}" font-size="${o.size || 14}" font-weight="${o.w || 400}" fill="${o.fill || C.text}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}${o.ls ? ` letter-spacing="${o.ls}"` : ""}>${esc(s)}</text>`;
  let s = "";

  // KPI tiles
  const kpis = [
    [d.total.toLocaleString("en-US"), "Contributions", "in the last 12 months"],
    current >= 3
      ? [`${current}`, "Current streak", "days in a row"]
      : [`${d.weeks.flat().filter((x) => x.n > 0).length}`, "Active days", "with contributions, past year"],
    [`${longest}`, "Longest streak", "days, past year"],
    [`${d.repos}`, "Public repositories", d.stars >= 5 ? `${d.stars} stars · ${d.followers} followers` : "original, non-fork projects"],
  ];
  const kw = (W - pad * 2 - 16 * 3) / 4;
  kpis.forEach(([n, l, sub], i) => {
    const x = pad + i * (kw + 16);
    s += `<rect x="${x}" y="${pad}" width="${kw}" height="104" rx="14" fill="${C.surf}" stroke="${C.line}"/>`;
    s += `<text x="${x + 22}" y="${pad + 50}" font-family="${F}" font-size="34" font-weight="800" letter-spacing="-1" fill="url(#acc)">${esc(n)}</text>`;
    s += t(x + 22, pad + 75, l, { size: 16, w: 700 }) + t(x + 22, pad + 95, sub, { size: 13.5, fill: C.muted });
  });

  // Heatmap
  const hx = pad + 34, hy = 196, cell = 15, gap = 5;
  const max = Math.max(1, ...d.weeks.flat().map((x) => x.n));
  const level = (n) => (n === 0 ? 0 : Math.min(4, 1 + Math.floor((n / max) * 3.999)));
  let lastMonth = -1, lastLabelX = -99;
  d.weeks.forEach((wk, wi) => {
    const x = hx + wi * (cell + gap);
    const m = new Date(wk[0].date + "T00:00:00Z").getUTCMonth();
    if (m !== lastMonth && wi < d.weeks.length - 2 && x - lastLabelX > 44) {
      lastLabelX = x;
      s += t(x, hy - 12, new Date(Date.UTC(2000, m, 1)).toLocaleString("en-US", { month: "short", timeZone: "UTC" }), { size: 13, fill: C.muted, mono: true });
    }
    lastMonth = m;
    s += `<g class="c" style="animation-delay:${(wi * 0.025).toFixed(3)}s">`;
    wk.forEach((day) => {
      const dow = new Date(day.date + "T00:00:00Z").getUTCDay();
      s += `<rect x="${x}" y="${hy + dow * (cell + gap)}" width="${cell}" height="${cell}" rx="4" fill="${C.levels[level(day.n)]}"><title>${day.n} on ${day.date}</title></rect>`;
    });
    s += `</g>`;
  });
  ["Mon", "Wed", "Fri"].forEach((l, i) => (s += t(pad, hy + (1 + i * 2) * (cell + gap) + 12, l, { size: 12.5, fill: C.muted, mono: true })));
  const ly = hy + 7 * (cell + gap) + 14;
  s += t(W - pad - 170, ly + 11, "Less", { size: 11.5, fill: C.dim, mono: true, anchor: "end" });
  C.levels.forEach((c, i) => (s += `<rect x="${W - pad - 160 + i * 20}" y="${ly}" width="14" height="14" rx="4" fill="${c}"/>`));
  s += t(W - pad - 52, ly + 11, "More", { size: 11.5, fill: C.dim, mono: true });

  // Languages
  const langs = Object.entries(d.langs).sort((a, b) => b[1].size - a[1].size);
  const top = langs.slice(0, 6), rest = langs.slice(6).reduce((a, [, v]) => a + v.size, 0);
  if (rest) top.push(["Other", { size: rest, color: "#8B8B94" }]);
  const sum = top.reduce((a, [, v]) => a + v.size, 0) || 1;
  const by = 400, bw = W - pad * 2;
  s += t(pad, by - 14, "LANGUAGES", { size: 13, w: 600, fill: C.a2, mono: true, ls: 1.5 });
  s += `<clipPath id="bar"><rect x="${pad}" y="${by}" width="${bw}" height="10" rx="5"/></clipPath><g clip-path="url(#bar)">`;
  let bx = pad;
  top.forEach(([, v]) => { const w = (v.size / sum) * bw; s += `<rect x="${bx}" y="${by}" width="${w + 1}" height="10" fill="${v.color}"/>`; bx += w; });
  s += `</g>`;
  let lx = pad;
  top.forEach(([name, v]) => {
    const label = `${name} ${((v.size / sum) * 100).toFixed(1)}%`;
    const w = label.length * 8.3 + 36;
    if (lx + w > W - pad + 20) return;
    s += `<circle cx="${lx + 6}" cy="${by + 35}" r="6" fill="${v.color}"/>` + t(lx + 18, by + 40, label, { size: 15, fill: C.muted });
    lx += w;
  });

  const stamp = new Date().toISOString().slice(0, 10);
  s += t(W - pad, by - 14, `updated ${stamp}`, { size: 11.5, fill: C.dim, mono: true, anchor: "end" });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub activity: ${d.total} contributions in the last year, ${current}-day current streak, ${d.repos} public repositories">
<defs><linearGradient id="acc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.a1}"/><stop offset="1" stop-color="${C.a2}"/></linearGradient>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.edge}" stop-opacity="0.16"/><stop offset="0.5" stop-color="${C.edge}" stop-opacity="0.05"/><stop offset="1" stop-color="${C.edge}" stop-opacity="0.12"/></linearGradient>
<clipPath id="clip"><rect width="${W}" height="${H}" rx="20"/></clipPath></defs>
<style>.c{animation:in .6s ease-out both}@keyframes in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}</style>
<g clip-path="url(#clip)"><rect width="${W}" height="${H}" fill="${C.bg}"/>${s}</g>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="19.5" fill="none" stroke="url(#edge)"/>
</svg>`;
}

const data = process.env.MOCK ? mockData() : await fetchData();
fs.mkdirSync(outDir, { recursive: true });
for (const C of Object.values(THEMES)) {
  fs.writeFileSync(path.join(outDir, `github-stats-${C.suffix}.svg`), render(data, C));
}
console.log(`stats: ${data.total} contributions, ${data.repos} repos -> ${outDir}`);
