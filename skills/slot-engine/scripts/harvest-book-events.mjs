#!/usr/bin/env node
/**
 * Harvest book event type names from this game's frontend (and math flow).
 * Writes book-events.txt (one type per line). Verify fails on unknown types.
 *
 *   node harvest-book-events.mjs <gameRoot> [outFile]
 */
import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { slotEngineScript } from "./skill-dir.mjs"

const ALWAYS = ["reveal", "finalWin", "setWin", "setTotalWin", "winInfo", "wincap"]

function main() {
  const root = path.resolve(process.argv[2] || ".")
  const out = path.resolve(process.argv[3] || path.join(root, "math-slot-engine", "book-events.txt"))
  const detect = slotEngineScript("detect-game.mjs")
  const r = spawnSync(process.execPath, [detect, root], { encoding: "utf8" })
  if (r.status === 1) {
    process.stderr.write(r.stderr || r.stdout)
    process.exit(1)
  }
  let report
  try {
    report = JSON.parse(r.stdout)
  } catch {
    console.error(r.stdout)
    process.exit(1)
  }
  const types = [...new Set([...ALWAYS, ...(report.eventTypes || [])])].sort()
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, `# allowlist — harvested from ${root}\n${types.join("\n")}\n`)
  console.log("wrote", out)
  console.log(types.join(", "))
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) main()
