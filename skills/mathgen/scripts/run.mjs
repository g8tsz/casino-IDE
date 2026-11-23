#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const rtp = process.argv[2];
const maxWin = process.argv[3];
if (!rtp || !maxWin) {
  console.error("usage: run.mjs <rtp> <maxwin>");
  process.exit(2);
}

const candidates = [
  process.cwd(),
  process.env.ONESHOT_MATH_ROOT,
  join(homedir(), "oneshot-math"),
].filter(Boolean);

const root = candidates.find((dir) => existsSync(join(dir, "src/cli.ts")));
if (!root) {
  console.error("oneshot-math not found (set ONESHOT_MATH_ROOT or run from the repo)");
  process.exit(1);
}

const result = spawnSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["tsx", "src/cli.ts", "mathgen", rtp, maxWin, ...process.argv.slice(4)],
  { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
);
process.exit(result.status ?? 1);
