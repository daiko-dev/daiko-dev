import fs from "node:fs";
import path from "node:path";

const username = process.env.GITHUB_OWNER || "daiko-dev";
const token = process.env.GITHUB_TOKEN || "";
const outDir = path.resolve("assets");

const MONO = "ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace";
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

const themes = {
  dark: {
    bg: "#0a0d12",
    card: "#12161f",
    cardBorder: "#1e2636",
    outerBorder: "#222a38",
    divider: "#1c2432",
    ink: "#f4f4f5",
    muted: "#8b949e",
    violet: "#ac77f2",
    blue: "#3aa0dc",
    emerald: "#10b981",
    emptyStar: "#27272a",
  },
  light: {
    bg: "#f8fafc",
    card: "#ffffff",
    cardBorder: "#e2e8f0",
    outerBorder: "#cbd5e1",
    divider: "#e2e8f0",
    ink: "#09090b",
    muted: "#475569",
    violet: "#7c3aed",
    blue: "#0284c7",
    emerald: "#059669",
    emptyStar: "#cbd5e1",
  },
};

async function fetchStats() {
  if (token) {
    const query = `query($login:String!){user(login:$login){contributionsCollection{totalCommitContributions totalPullRequestContributions contributionCalendar{totalContributions weeks{contributionDays{contributionCount date}}}}}}`;
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "daiko-galaxy-updater",
      },
      body: JSON.stringify({ query, variables: { login: username } }),
    });
    if (res.ok) {
      const json = await res.json();
      const col = json?.data?.user?.contributionsCollection;
      if (col) {
        const weeks = col.contributionCalendar.weeks;
        const days = weeks.flatMap((w) => w.contributionDays);
        const weekTotals = weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0));
        return {
          days,
          totalContribs: col.contributionCalendar.totalContributions,
          totalCommits: col.totalCommitContributions,
          totalPRs: col.totalPullRequestContributions,
          peakWeek: Math.max(0, ...weekTotals),
          activeDays: days.filter((d) => d.contributionCount > 0).length,
        };
      }
    }
  }
  throw new Error("Could not fetch GitHub contributions via GraphQL");
}

function getStreaks(days) {
  const sortedDays = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let longestStreak = 0;
  let streak = 0;

  for (const day of sortedDays) {
    streak = day.contributionCount > 0 ? streak + 1 : 0;
    longestStreak = Math.max(longestStreak, streak);
  }

  const today = Math.floor(Date.now() / 86400000);
  const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / 86400000;
  let lastActiveIndex = -1;

  for (let i = sortedDays.length - 1; i >= 0; i -= 1) {
    if (sortedDays[i].contributionCount > 0) {
      lastActiveIndex = i;
      break;
    }
  }

  let currentStreak = 0;
  const daysSinceLastContribution = lastActiveIndex >= 0
    ? today - dayNumber(sortedDays[lastActiveIndex].date)
    : Infinity;
  if (daysSinceLastContribution >= 0 && daysSinceLastContribution <= 1) {
    let expectedDay = dayNumber(sortedDays[lastActiveIndex].date);
    for (let i = lastActiveIndex; i >= 0; i -= 1) {
      const day = sortedDays[i];
      if (day.contributionCount === 0 || dayNumber(day.date) !== expectedDay) break;
      currentStreak += 1;
      expectedDay -= 1;
    }
  }

  return { currentStreak, longestStreak };
}

function renderGalaxy(mode, data) {
  const t = themes[mode];
  const { days, totalContribs, totalCommits, totalPRs, peakWeek, activeDays, currentStreak, longestStreak } = data;
  const cx = 560;
  const cy = 112;
  let stars = "";
  days.forEach((d, idx) => {
    const ratio = idx / Math.max(1, days.length - 1);
    const arm = idx % 2 === 0 ? 0 : Math.PI;
    const angle = arm + (1 - ratio) * Math.PI * 2.6;
    const radiusX = 14 + (1 - ratio) * 238;
    const radiusY = 6 + (1 - ratio) * 76;
    const sx = cx + Math.cos(angle) * radiusX;
    const sy = cy + Math.sin(angle) * radiusY;
    const c = d.contributionCount;
    const r = c === 0 ? 0.9 : Math.min(4.2, 1.3 + Math.sqrt(c) * 0.48);
    const fill = c === 0 ? t.emptyStar : c >= 15 ? "#e879f9" : c >= 6 ? t.violet : t.blue;
    const op = c === 0 ? 0.45 : Math.min(1, 0.58 + c * 0.04);
    const cls = c >= 10 ? ` class="star-twinkle"` : "";
    stars += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" opacity="${op.toFixed(2)}"${cls}/>`;
    if (c >= 20) {
      stars += `<line x1="${(sx - 6).toFixed(1)}" y1="${sy.toFixed(1)}" x2="${(sx + 6).toFixed(1)}" y2="${sy.toFixed(1)}" stroke="${t.ink}" stroke-opacity="0.7" stroke-width="0.9"/>`;
      stars += `<line x1="${sx.toFixed(1)}" y1="${(sy - 6).toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(sy + 6).toFixed(1)}" stroke="${t.ink}" stroke-opacity="0.7" stroke-width="0.9"/>`;
    }
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="244" viewBox="0 0 860 244" role="img" aria-label="Contribution Galaxy">
  <defs>
    <style>
      @keyframes twinkle { 0%, 100% { opacity: 0.95; } 50% { opacity: 0.45; } }
      .star-twinkle { animation: twinkle 3.2s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) { .star-twinkle { animation: none; } }
    </style>
    <radialGradient id="coreGlow_${mode}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${t.ink}" stop-opacity="${mode === "dark" ? "0.75" : "0.55"}"/>
      <stop offset="22%" stop-color="${t.violet}" stop-opacity="0.48"/>
      <stop offset="60%" stop-color="${t.blue}" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="${t.bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0.5" y="0.5" width="859" height="243" rx="14" fill="${t.bg}" stroke="${t.outerBorder}"/>
  <ellipse cx="${cx}" cy="${cy}" rx="150" ry="62" fill="url(#coreGlow_${mode})"/>
  ${stars}
  <circle cx="${cx}" cy="${cy}" r="5" fill="${t.ink}"/>

  <rect x="24" y="24" width="246" height="196" rx="10" fill="${t.card}" fill-opacity="0.92" stroke="${t.cardBorder}"/>
  <text x="42" y="52" font-family="${MONO}" font-weight="700" font-size="11.5" fill="${t.blue}">CONTRIBUTION GALAXY</text>
  <text x="42" y="92" font-family="${MONO}" font-weight="700" font-size="34" fill="${t.ink}">${totalContribs}</text>
  <text x="42" y="112" font-family="${SANS}" font-size="12" fill="${t.muted}">contributions in the last year</text>
  <line x1="42" y1="128" x2="250" y2="128" stroke="${t.divider}"/>
  <text x="42" y="150" font-family="${MONO}" font-size="11.5" fill="${t.violet}">COMMITS: ${totalCommits}   PRs: ${totalPRs}</text>
  <text x="42" y="172" font-family="${MONO}" font-size="11.5" fill="${t.emerald}">PEAK WK: ${peakWeek}   DAYS: ${activeDays}</text>
  <text x="42" y="194" font-family="${MONO}" font-size="10.5" fill="${t.blue}">STREAK ${currentStreak}D / BEST ${longestStreak}D</text>
</svg>`;
}

const stats = await fetchStats();
Object.assign(stats, getStreaks(stats.days));
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "galaxy-dark.svg"), renderGalaxy("dark", stats), "utf8");
fs.writeFileSync(path.join(outDir, "galaxy-light.svg"), renderGalaxy("light", stats), "utf8");
console.log(`Updated galaxy SVGs (${stats.totalContribs} contributions)`);
