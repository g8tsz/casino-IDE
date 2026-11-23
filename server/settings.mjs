// Settings + API keys. Stored outside the repo, in the user's profile.
// Keys are encrypted with Electron safeStorage when the desktop app runs the server (secretBox injected).
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

// Where settings, keys, saved chats, the spend ledger and audit results are kept. Order: CASINO_STUDIO_DATA,
// then the folder named in <home>/.casino-studio/location.txt (set from Settings), then <home>/.casino-studio.
const HOME_DIR = path.join(os.homedir(), ".casino-studio")
const POINTER = path.join(HOME_DIR, "location.txt")
function pointed() { try { const p = fs.readFileSync(POINTER, "utf8").trim(); return p && fs.existsSync(p) ? p : "" } catch { return "" } }
export const DATA_DIR = process.env.CASINO_STUDIO_DATA || pointed() || HOME_DIR
// Copies everything to a new folder and points the app at it. Takes effect the next time the app starts.
export function moveDataTo(target) {
  const dest = path.resolve(String(target || "").trim())
  if (!path.isAbsolute(String(target || "").trim())) throw new Error("Give the full path of the folder, for example Z:\\casino-studio-data.")
  fs.mkdirSync(dest, { recursive: true })
  if (dest !== DATA_DIR && fs.existsSync(DATA_DIR)) fs.cpSync(DATA_DIR, dest, { recursive: true, filter: src => path.basename(src) !== "location.txt" })
  fs.mkdirSync(HOME_DIR, { recursive: true })
  fs.writeFileSync(POINTER, dest)
  return dest
}
export const nextDataDir = () => process.env.CASINO_STUDIO_DATA || pointed() || HOME_DIR
const FILE = path.join(DATA_DIR, "settings.json")

// Prices are USD per 1M tokens. Claude prices: Anthropic price list cached 2026-11-03.
// OpenAI prices are starting values only: check them against your OpenAI price page and edit in Settings.
export const DEFAULT_MODELS = [
  { id: "claude-opus-5-5", provider: "claude", label: "Claude Opus 5.5", window: 1000000, in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 },
  { id: "claude-fable-5-2", provider: "claude", label: "Claude Fable 5.2", in: 8, out: 40, cacheRead: 0.2, cacheWrite: 10 },
  { id: "claude-sonnet-5-5", provider: "claude", label: "Claude Sonnet 5.5", in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  { id: "claude-haiku-5-5", provider: "claude", label: "Claude Haiku 5.5", in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  { id: "gpt-5", provider: "openai", label: "GPT-5", in: 1.25, out: 10, cacheRead: 0.125, cacheWrite: 1.25, unverified: true },
  { id: "gpt-5-mini", provider: "openai", label: "GPT-5 mini", in: 0.25, out: 2, cacheRead: 0.025, cacheWrite: 0.25, unverified: true },
]

const DEFAULTS = {
  workspace: "",            // games folder; filled in by the server on first run
  skillRoots: [],           // extra skill folders
  myGames: [],              // game folders shown in the app; games already in the folder are not listed until added
  models: DEFAULT_MODELS,
  // "Auto" picks a model by the kind of job.
  routes: {
    math: "claude-opus-5-5",
    audit: "claude-opus-5-5",
    code: "claude-opus-5-5",
    text: "claude-sonnet-5-5",
    quick: "claude-haiku-5-5",
  },
  effort: "medium",        // thinking depth for Claude: medium is the cost-saving default; raise it for hard problems
  monthlyBudget: 0,         // USD; 0 = no limit shown
  autoApproveWrites: false,
  autoApproveCommands: false,
  funRules: null,           // overrides for math fun rules
  // Prompt optimizer: "off", "button" (free hints + an Improve button), or "ask" (every message is rewritten by the
  // small model and shown to you before it is sent). Start a message with * to send it as typed.
  promptOptimizer: { mode: "button", model: "claude-haiku-5-5" },
  imageModel: "gpt-image-2.5-sunburst",   // OpenAI image model for the Art panel and the generate_image tool
  imageQuality: "medium",
  imagePrices: null,        // { textIn, imageIn, imageOut } USD per 1M tokens; null = cost shown as not priced
  keys: {},                 // { claude: "enc:..." | "raw:...", openai: ... }
}

let box = null
export function setSecretBox(b) { box = b }

let cache = null
export function load() {
  if (cache) return cache
  let saved = {}
  try { saved = JSON.parse(fs.readFileSync(FILE, "utf8")) } catch {}
  cache = { ...DEFAULTS, ...saved, routes: { ...DEFAULTS.routes, ...(saved.routes || {}) }, promptOptimizer: { ...DEFAULTS.promptOptimizer, ...(saved.promptOptimizer || {}) } }
  if (!Array.isArray(cache.models) || !cache.models.length) cache.models = DEFAULT_MODELS
  return cache
}
export function save(patch) {
  const s = load()
  for (const k of Object.keys(patch)) if (k !== "keys" && k in DEFAULTS) s[k] = patch[k]
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(FILE, JSON.stringify(s, null, 2))
  return publicView()
}
export function setKey(provider, value) {
  const s = load()
  if (!value) delete s.keys[provider]
  else if (box?.available()) s.keys[provider] = "enc:" + box.encrypt(value)
  else s.keys[provider] = "raw:" + Buffer.from(value, "utf8").toString("base64")
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(FILE, JSON.stringify(s, null, 2))
}
export function getKey(provider) {
  const env = provider === "claude" ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY
  const v = load().keys[provider]
  if (v?.startsWith("enc:")) { try { return box.decrypt(v.slice(4)) } catch { return env || "" } }
  if (v?.startsWith("raw:")) return Buffer.from(v.slice(4), "base64").toString("utf8")
  return env || ""
}
export function keySource(provider) {
  const v = load().keys[provider]
  if (v) return v.startsWith("enc:") ? "saved (encrypted)" : "saved"
  const env = provider === "claude" ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY
  return env ? "environment variable" : ""
}
// Never send key values to the page.
export function publicView() {
  const s = load()
  const { keys, ...rest } = s
  return { ...rest, dataDir: DATA_DIR, nextDataDir: nextDataDir(), keyStatus: { claude: keySource("claude"), openai: keySource("openai") }, encrypted: !!box?.available() }
}
export function modelInfo(id) {
  return load().models.find(m => m.id === id) || null
}
