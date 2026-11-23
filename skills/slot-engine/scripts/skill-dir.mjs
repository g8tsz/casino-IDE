import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))

/** Resolve slot-engine skill root (scripts/..). Works on Windows USERPROFILE. */
export function slotEngineSkillRoot() {
  const home = process.env.USERPROFILE || process.env.HOME || ""
  const candidates = [
    path.resolve(here, ".."),
    path.join(home, ".cursor", "skills", "slot-engine"),
    path.join(process.cwd(), ".cursor", "skills", "slot-engine"),
    path.join(process.cwd(), "..", ".cursor", "skills", "slot-engine"),
    path.join(process.cwd(), "..", "..", ".cursor", "skills", "slot-engine"),
  ]
  for (const root of candidates) {
    if (fs.existsSync(path.join(root, "SKILL.md")) && fs.existsSync(path.join(root, "scripts"))) {
      return root
    }
  }
  return path.resolve(here, "..")
}

export function slotEngineScript(name) {
  return path.join(slotEngineSkillRoot(), "scripts", name)
}

export const CORE_PIN = "0.3.2"
export const OPTIMIZER_PIN = "0.1.0"
export const PUBLISH_MIN_SIMS = 100_000
export const SMOKE_SIMS = 2_000
