// AI spend: what each AI has cost and how much it has been used, from the local ledger of every request.
import * as api from "./api.js"
import { h, money, kTok, num } from "./ui.js"
import { app, go } from "./main.js"

export async function render(el) {
  const s = await api.get("/spend")
  const budget = app.state.settings.monthlyBudget
  el.append(h("h2", "AI spend"), h("div.sub", "Counted from the token usage each provider reports, priced with the per-model prices in Settings. The provider's own bill is the final word."))
  const tile = (k, v, d) => h("div.tile", h("div.k", k), h("div.v", v), h("div.d", d))
  const share = p => s.byProvider[p] || { usd: 0, requests: 0, in: 0, out: 0, cacheRead: 0, cacheWrite: 0 }
  const c = share("claude"), o = share("openai")
  el.append(h("div.tiles",
    tile("Today", money(s.today.usd), `${s.today.requests} requests`),
    tile("This month", money(s.month.usd), budget > 0 ? `of ${money(budget)} budget` : `${s.month.requests} requests`),
    tile("Claude this month", money(c.usd), `${c.requests} requests · ${kTok(c.in + c.cacheRead + c.cacheWrite)} in · ${kTok(c.out)} out`),
    tile("ChatGPT this month", money(o.usd), `${o.requests} requests · ${kTok(o.in + o.cacheRead)} in · ${kTok(o.out)} out`),
    tile("All time", money(s.total.usd), `${num(s.total.requests)} requests`)))
  if (budget > 0) el.append(h("div.bar", { style: { margin: "12px 0", height: "8px" } }, h("i", { style: { width: Math.min(100, 100 * s.month.usd / budget) + "%", background: s.month.usd >= budget ? "var(--bad)" : "var(--blue)" } })))
  if (s.month.unpriced) el.append(h("div.banner.warn", { style: { marginTop: "12px" } }, h("div", h("b", `${s.month.unpriced} requests this month have no price`), "They used a model that is not in the price list, so they count as $0."), h("div.grow"), h("button.btn", { onclick: () => go("settings") }, "Set prices")))
  if (!s.total.requests) return el.append(h("div.muted", { style: { marginTop: "16px" } }, "No AI requests yet. Every reply in the chat shows its own cost; they add up here."))

  const peak = Math.max(...s.days.map(d => d.usd), 0.0001)
  el.append(h("h3", { style: { margin: "20px 0 8px" } }, "Last 30 days"), h("div.spark", s.days.map(d => h("i", { title: `${d.day}: ${money(d.usd)}, ${d.requests} requests`, style: { height: Math.max(2, 100 * d.usd / peak) + "%" } }))))
  const table = (title, obj, label) => {
    const rows = Object.entries(obj).sort((a, b) => b[1].usd - a[1].usd)
    if (!rows.length) return
    const t = h("table", h("tr", h("th", label), h("th.num", "Cost"), h("th.num", "Requests"), h("th.num", "Tokens in"), h("th.num", "From cache"), h("th.num", "Tokens out")))
    for (const [k, v] of rows) { const tin = v.in + v.cacheRead + v.cacheWrite; t.append(h("tr", h("td", k), h("td.num", money(v.usd)), h("td.num", num(v.requests)), h("td.num", kTok(tin)), h("td.num", tin ? Math.round(100 * v.cacheRead / tin) + "%" : "0%"), h("td.num", kTok(v.out)))) }
    el.append(h("h3", { style: { margin: "20px 0 4px" } }, title), t)
  }
  table("By model, this month", s.byModel, "Model")
  table("By kind of job, this month", s.byKind, "Job")
  table("By game, this month", s.byGame, "Game")
  const t = h("table", h("tr", h("th", "When"), h("th", "Model"), h("th", "Job"), h("th", "Game"), h("th.num", "In"), h("th.num", "Cached"), h("th.num", "Out"), h("th.num", "Cost")))
  for (const r of s.recent) t.append(h("tr", h("td.muted", new Date(r.t).toLocaleString()), h("td", r.model), h("td", r.kind), h("td", r.game), h("td.num", kTok((r.in || 0) + (r.cacheWrite || 0))), h("td.num", kTok(r.cacheRead || 0)), h("td.num", kTok(r.out || 0)), h("td.num", money(r.usd))))
  el.append(h("h3", { style: { margin: "20px 0 4px" } }, "Latest requests"), t)
}
