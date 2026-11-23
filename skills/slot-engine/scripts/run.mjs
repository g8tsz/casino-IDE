#!/usr/bin/env node
/**
 * Windows-safe entry: resolve this skill's scripts via USERPROFILE / cwd.
 *
 *   node run.mjs detect <gameRoot>
 *   node run.mjs harvest <gameRoot> [outFile]
 *   node run.mjs probe <publish_files_dir>
 */
import { spawnSync } from "node:child_process"
import { slotEngineScript } from "./skill-dir.mjs"

const cmd = process.argv[2]
const rest = process.argv.slice(3)
const map = {
  detect: "detect-game.mjs",
  harvest: "harvest-book-events.mjs",
  probe: "lut-weighted-probe.mjs",
}
const file = map[cmd]
if (!file) {
  console.error("usage: node run.mjs detect|harvest|probe ...")
  process.exit(1)
}
const r = spawnSync(process.execPath, [slotEngineScript(file), ...rest], { stdio: "inherit" })
process.exit(r.status ?? 1)
