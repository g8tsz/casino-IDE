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

// Savings from the prompt cache: what the cached tokens would have cost at the full input price, minus what they cost.
function cacheSaved(r) {
  const m = r.cacheRead ? modelInfo(r.model) : null
  if (!m) return 0
  return ((r.cacheRead || 0) / 1e6) * (m.in - (m.cacheRead ?? m.in * 0.1))
}

// period: today | 7d | 30d | month | lastmonth | all. tz: the page's getTimezoneOffset(), so days are the user's days.
export const PERIODS = { today: "Today", "7d": "7 days", "30d": "30 days", month: "This month", lastmonth: "Last month", all: "All time" }
export function summary({ period = "month", tz = 0 } = {}) {
  if (!PERIODS[period]) period = "month"
  const all = rows()
  const local = t => new Date(new Date(t).getTime() - tz * 60000).toISOString()
  const nowL = local(Date.now()), dayKey = nowL.slice(0, 10), monthKey = nowL.slice(0, 7)
  const dayOf = n => local(Date.now() - n * 86400000).slice(0, 10)
  const lm = new Date(nowL.slice(0, 7) + "-01T00:00:00Z"); lm.setUTCMonth(lm.getUTCMonth() - 1)
  const lastMonthKey = lm.toISOString().slice(0, 7)
  const inPeriod = k => period === "all" ? true : period === "today" ? k.startsWith(dayKey) : period === "month" ? k.startsWith(monthKey)
    : period === "lastmonth" ? k.startsWith(lastMonthKey) : k.slice(0, 10) > dayOf(period === "7d" ? 7 : 30)
  const blank = () => ({ requests: 0, in: 0, out: 0, cacheRead: 0, cacheWrite: 0, usd: 0, unpriced: 0, saved: 0, images: 0 })
  const add = (a, r) => {
    a.requests++; a.in += r.in || 0; a.out += r.out || 0; a.cacheRead += r.cacheRead || 0; a.cacheWrite += r.cacheWrite || 0
    if (r.usd == null) a.unpriced++; else a.usd += r.usd
    a.saved += cacheSaved(r); if (r.kind === "image") a.images += r.count || 1
  }
  const total = blank(), month = blank(), today = blank(), sel = blank()
  const byProvider = {}, byModel = {}, byKind = {}, byDay = {}, byGame = {}, byChat = {}
  const picked = []
  for (const r of all) {
    const k = local(r.t)
    add(total, r)
    if (k.startsWith(monthKey)) add(month, r)
    if (k.startsWith(dayKey)) add(today, r)
    add(byDay[k.slice(0, 10)] ||= { ...blank(), claude: 0, openai: 0 }, r)
    byDay[k.slice(0, 10)][r.provider === "openai" ? "openai" : "claude"] += r.usd || 0
    if (!inPeriod(k)) continue
    add(sel, r); picked.push({ ...r, local: k })
    add(byProvider[r.provider] ||= blank(), r)
    add(byModel[r.model] ||= blank(), r)
    add(byKind[r.kind] ||= blank(), r)
    add(byGame[r.game || "(no project)"] ||= blank(), r)
    if (r.chatId) add(byChat[r.chatId] ||= blank(), r)
  }
  // Every one of the last 30 days, zero days included, so the chart reads as a calendar.
  const days = []
  for (let n = 29; n >= 0; n--) { const d = dayOf(n); days.push({ day: d, ...(byDay[d] || { ...blank(), claude: 0, openai: 0 }) }) }
  // This month's pace: spent so far divided by the days gone, times the days in the month.
  const dom = Number(dayKey.slice(8, 10)), dim = new Date(Date.UTC(Number(monthKey.slice(0, 4)), Number(monthKey.slice(5, 7)), 0)).getUTCDate()
  const forecast = month.usd / dom * dim
  return { period, periods: PERIODS, total, month, today, selected: sel, monthKey, forecast, daysInMonth: dim, dayOfMonth: dom,
    byProvider, byModel, byKind, byGame, byChat, days, recent: picked.slice(-60).reverse() }
}

export function csv() {
  const cols = ["t", "provider", "model", "kind", "game", "chatId", "in", "cacheRead", "cacheWrite", "out", "usd"]
  return [cols.join(","), ...rows().map(r => cols.map(c => { const v = r[c] ?? ""; return /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v }).join(","))].join("\n") + "\n"
}
