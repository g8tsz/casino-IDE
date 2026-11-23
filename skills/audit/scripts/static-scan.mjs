#!/usr/bin/env node
/**
 * Static signals for /audit. Does not replace playtest or LUT math.
 * Usage: node static-scan.mjs <gameRoot>
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] || ".");
if (!fs.existsSync(root)) {
  console.error(`gameRoot not found: ${root}`);
  process.exit(1);
}

const SKIP_DIR = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "_app",
  "immutable",
  "publishes",
  "graphify-out",
  ".turbo",
]);

const TEXT_EXT = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".svelte",
  ".vue",
  ".html",
  ".css",
  ".json",
  ".md",
  ".txt",
  ".svg",
]);

const checks = [
  { id: "rgs_url_query", re: /rgs_url/i, want: "hit" },
  { id: "authenticate", re: /authenticate/i, want: "hit" },
  { id: "play_request", re: /\/play\b|wallet\/play/i, want: "hit" },
  { id: "end_round", re: /end-round|endRound|end_round/i, want: "hit" },
  { id: "replay_query", re: /replay\s*===?\s*['\"]true['\"]|replay=true|params\.replay|searchParams\.get\(\s*['\"]replay['\"]/i, want: "hit" },
  { id: "replay_endpoint", re: /bet\/replay/i, want: "hit" },
  { id: "spacebar", re: /Spacebar|key\s*===?\s*['\"] |\.code\s*===?\s*['\"]Space['\"]|keyCode\s*===?\s*32/i, want: "hit" },
  { id: "mute_or_sound", re: /mute|setMuted|soundEnabled|audioEnabled|disable sounds/i, want: "hit" },
  { id: "autoplay", re: /autoplay|autoPlay|auto-bet|autoBet/i, want: "info" },
  { id: "social_mode", re: /social\s*===?\s*['\"]true['\"]|social=true|sweeps_/i, want: "hit" },
  { id: "disclaimer", re: /Malfunction voids|Remote Game Server/i, want: "hit" },
  { id: "loader_widget", re: /Stake Engine Loader|stake-engine-loader|engine-loader/i, want: "fail-if-hit" },
  { id: "external_font_cdn", re: /fonts\.googleapis|fonts\.gstatic|unpkg\.com|cdn\.jsdelivr|ajax\.googleapis/i, want: "fail-if-hit" },
  { id: "hardcoded_rgs_host", re: /https?:\/\/rgs\.stake-engine\.com/i, want: "fail-if-hit" },
  { id: "user_scalable", re: /user-scalable\s*=\s*yes/i, want: "fail-if-hit" },
  { id: "maximum_scale", re: /maximum-scale\s*=\s*1/i, want: "info" },
];

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.name.startsWith(".") && e.name !== ".env.example") continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIR.has(e.name)) continue;
      walk(full, out);
    } else if (TEXT_EXT.has(path.extname(e.name).toLowerCase())) {
      out.push(full);
    }
  }
}

const files = [];
walk(root, files);

const hits = {};
for (const c of checks) hits[c.id] = [];

for (const file of files) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    continue;
  }
  if (text.length > 2_000_000) continue;
  const rel = path.relative(root, file);
  const lines = text.split(/\r?\n/);
  for (const c of checks) {
    lines.forEach((line, i) => {
      if (c.re.test(line)) {
        hits[c.id].push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
      }
    });
  }
}

const report = {
  gameRoot: root,
  fileCount: files.length,
  results: checks.map((c) => {
    const list = hits[c.id];
    let status = "INFO";
    if (c.want === "hit") status = list.length ? "PASS_SIGNAL" : "MISSING";
    if (c.want === "fail-if-hit") status = list.length ? "FAIL_SIGNAL" : "PASS_SIGNAL";
    return {
      id: c.id,
      status,
      count: list.length,
      samples: list.slice(0, 8),
    };
  }),
};

console.log(JSON.stringify(report, null, 2));

const hardFails = report.results.filter((r) => r.status === "FAIL_SIGNAL");
const missing = report.results.filter((r) => r.status === "MISSING");
if (hardFails.length || missing.length) {
  process.exitCode = 2;
}
