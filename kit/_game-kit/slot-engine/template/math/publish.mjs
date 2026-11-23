// Copies the final math files to ../upload/Math (upload that folder, named exactly "Math", to Stake) and runs the
// shared checks: Math SDK rgs_verification, payouts in steps of 10, RTP per mode, max win.
import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(HERE, "__build__", "publish_files")
const DST = path.join(HERE, "..", "upload", "Math")
if (!fs.existsSync(path.join(SRC, "index.json"))) { console.error("No __build__/publish_files/index.json - run `npm run math` first."); process.exit(1) }
// Slot Engine writes empty zstd frames into the books; Node's zstd (the local server) cannot read those. Rewrite each as one clean frame.
const rp = spawnSync("python", [path.join(HERE, "tools", "repack_books.py"), SRC], { stdio: "inherit" })
if (rp.status) process.exit(rp.status)
const index = JSON.parse(fs.readFileSync(path.join(SRC, "index.json"), "utf8"))
fs.rmSync(DST, { recursive: true, force: true })
fs.mkdirSync(DST, { recursive: true })
const keep = new Set(["index.json"])
for (const m of index.modes) { keep.add(m.events); keep.add(m.weights) }
for (const f of fs.readdirSync(SRC)) if (keep.has(f) || /^force_/.test(f)) fs.copyFileSync(path.join(SRC, f), path.join(DST, f))
console.log(`Math upload folder: ${DST}\n  ${fs.readdirSync(DST).join("\n  ")}`)
const verify = path.resolve(HERE, "..", "..", "_slot-engine", "verify_publish.py")
const r = spawnSync("python", [verify, DST, "--rtp", "0.967"], { stdio: "inherit" })
process.exit(r.status ?? 1)
