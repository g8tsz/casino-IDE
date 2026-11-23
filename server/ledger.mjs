// Spend ledger: one JSON line per AI request, kept in the user's profile.
import fs from "node:fs"
import path from "node:path"
import { DATA_DIR, modelInfo } from "./settings.mjs"

const FILE = path.join(DATA_DIR, "usage.jsonl")

// usage: { in, out, cacheRead, cacheWrite } token counts ("in" excludes cached tokens).
export function cost(modelId, usage) {
  const m = modelInfo(modelId)
  if (!m) return null
  const per = (n, price) => ((n || 0) / 1e6) * (price || 0)
  return per(usage.in, m.in) + per(usage.out, m.out) + per(usage.cacheRead, m.cacheRead ?? m.in * 0.1) + per(usage.cacheWrite, m.cacheWrite ?? m.in * 1.25)
}

// `usd` can be passed in for requests priced another way (image generation).
export function record({ provider, model, usage, kind, game, chatId, servedBy, usd: given }) {
  const usd = given !== undefined ? given : cost(servedBy || model, usage)
  const row = { t: new Date().toISOString(), provider, model: servedBy || model, kind: kind || "chat", game: game || "", chatId: chatId || "", ...usage, usd }
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.appendFileSync(FILE, JSON.stringify(row) + "\n")
  return row
}

export function rows() {
  let text = ""
  try { text = fs.readFileSync(FILE, "utf8") } catch { return [] }
  const out = []
  for (const line of text.split("\n")) { if (!line) continue; try { out.push(JSON.parse(line)) } catch {} }
  return out
}

export function summary() {
  const all = rows()
  const now = new Date()
  const monthKey = now.toISOString().slice(0, 7), dayKey = now.toISOString().slice(0, 10)
  const blank = () => ({ requests: 0, in: 0, out: 0, cacheRead: 0, cacheWrite: 0, usd: 0, unpriced: 0 })
  const add = (a, r) => {
    a.requests++; a.in += r.in || 0; a.out += r.out || 0; a.cacheRead += r.cacheRead || 0; a.cacheWrite += r.cacheWrite || 0
    if (r.usd == null) a.unpriced++; else a.usd += r.usd
  }
  const total = blank(), month = blank(), today = blank()
  const byProvider = {}, byModel = {}, byKind = {}, byDay = {}, byGame = {}
  for (const r of all) {
    add(total, r)
    if (r.t.startsWith(monthKey)) {
      add(month, r)
      add(byProvider[r.provider] ||= blank(), r)
      add(byModel[r.model] ||= blank(), r)
      add(byKind[r.kind] ||= blank(), r)
      if (r.game) add(byGame[r.game] ||= blank(), r)
    }
    if (r.t.startsWith(dayKey)) add(today, r)
    add(byDay[r.t.slice(0, 10)] ||= blank(), r)
  }
  const days = Object.keys(byDay).sort().slice(-30).map(d => ({ day: d, ...byDay[d] }))
  return { total, month, today, monthKey, byProvider, byModel, byKind, byGame, days, recent: all.slice(-40).reverse() }
}
