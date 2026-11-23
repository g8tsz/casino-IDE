// Opens the desktop window once, checks the page booted against the backend, and closes it.
import { spawnSync } from "node:child_process"
import os from "node:os"
import path from "node:path"
import { createRequire } from "node:module"
const electron = createRequire(import.meta.url)("electron")
const r = spawnSync(electron, ["."], { env: { ...process.env, CASINO_STUDIO_SMOKE: "1", CASINO_STUDIO_DATA: path.join(os.tmpdir(), "casino-studio-smoke") }, encoding: "utf8", timeout: 90_000 })
const line = (r.stdout + r.stderr).split("\n").find(l => l.startsWith("SMOKE_OK"))
console.log(line || "No SMOKE_OK line.\n" + r.stdout + r.stderr)
process.exit(line ? 0 : 1)
