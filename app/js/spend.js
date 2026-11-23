// AI spend: what each AI has cost and how much it has been used, from the local ledger of every request.
// Pick a period; everything below it (tiles, tables, latest requests) follows that period. Days are the user's days.
import * as api from "./api.js"
import { h, clear, money, kTok, num } from "./ui.js"
import { app, go } from "./main.js"

let period = "month", filter = ""
const tok = new URLSearchParams(location.search).get("t") || ""

export async function render(el) {
  const s = await api.get("/spend", { period, tz: new Date().getTimezoneOffset() })
  clear(el)
  const budget = app.state.settings.monthlyBudget
  const sel = s.selected, label = s.periods[s.period]
  el.append(h("div.row", h("h2", "AI spend"), h("div.grow"),
    h("a.btn", { href: "/api/spend/csv" + (tok ? "?t=" + tok : ""), download: "ai-spend.csv", title: "Every request as a spreadsheet" }, "Export CSV")),
    h("div.seg.periods", Object.entries(s.periods).map(([k, v]) => h("button" + (k === period ? ".on" : ""), { onclick: () => { period = k; render(el) } }, v))),
    h("div.sub", "Counted from the token usage each provider reports, priced with the per-model prices in Settings. The provider's own bill is the final word."))

  const tile = (k, v, d, cls = "") => h("div.tile" + cls, h("div.k", k), h("div.v", v), h("div.d", d))
  const tin = a => a.in + a.cacheRead + a.cacheWrite
  const reqs = n => `${num(n)} request${n === 1 ? "" : "s"}`
  const avg = sel.requests ? sel.usd / sel.requests : 0
  el.append(h("div.tiles",
    tile(label, money(sel.usd), `${reqs(sel.requests)}${budget > 0 && period === "month" ? ` · ${Math.round(100 * s.month.usd / budget)}% of budget` : ""}${sel.images ? ` · ${num(sel.images)} images` : ""}`),
    period !== "today" && tile("Today", money(s.today.usd), reqs(s.today.requests)),
    tile(period === "month" ? "All time" : "This month", money(period === "month" ? s.total.usd : s.month.usd), period !== "month" && budget > 0 ? `of ${money(budget)} budget · ${Math.round(100 * s.month.usd / budget)}%` : reqs(period === "month" ? s.total.requests : s.month.requests)),
    tile("Month at this pace", money(s.forecast), `day ${s.dayOfMonth} of ${s.daysInMonth}`, budget > 0 && s.forecast > budget ? ".warn" : ""),
    tile("Saved by the prompt cache", money(sel.saved), sel.cacheRead ? `${Math.round(100 * sel.cacheRead / Math.max(1, tin(sel)))}% of input came from cache` : "no cached input yet"),
    tile("Average request", money(avg), `${kTok(sel.requests ? tin(sel) / sel.requests : 0)} in · ${kTok(sel.requests ? sel.out / sel.requests : 0)} out`)))
  if (budget > 0) {
    const pct = Math.min(100, 100 * s.month.usd / budget), pace = Math.min(100, 100 * s.dayOfMonth / s.daysInMonth)
    el.append(h("div.spendbar", { title: `${money(s.month.usd)} of ${money(budget)}; the line marks how far through the month it is` },
      h("i", { style: { width: pct + "%", background: s.month.usd >= budget ? "var(--bad)" : pct > pace ? "var(--warn)" : "var(--blue)" } }), h("b", { style: { left: pace + "%" } })))
  } else el.append(h("div.faint", { style: { margin: "10px 0" } }, "No monthly budget set. ", h("button.link", { onclick: () => go("settings") }, "Set one in Settings"), " to get a warning before it runs over."))
  if (s.month.unpriced) el.append(h("div.banner.warn", { style: { marginTop: "12px" } }, h("div", h("b", `${s.month.unpriced} requests this month have no price`), "They used a model that is not in the price list, so they count as $0."), h("div.grow"), h("button.btn", { onclick: () => go("settings") }, "Set prices")))
  if (!s.total.requests) return el.append(h("div.muted", { style: { marginTop: "16px" } }, "No AI requests yet. Every reply in the chat shows its own cost; they add up here."))

  // Last 30 days, every day shown, Claude and ChatGPT stacked.
  const peak = Math.max(...s.days.map(d => d.usd), 0.0001)
  const chart = h("div.spendchart", s.days.map(d => h("div.col", { title: `${d.day}: ${money(d.usd)} (Claude ${money(d.claude)}, ChatGPT ${money(d.openai)}), ${d.requests} requests` },
    h("i.o", { style: { height: 100 * d.openai / peak + "%" } }), h("i.c", { style: { height: 100 * d.claude / peak + "%" } }))))
  const ticks = h("div.spendticks", s.days.filter((_, i) => i % 5 === 0 || i === 29).map(d => h("span", d.day.slice(5))))
  el.append(h("div.row", { style: { margin: "20px 0 8px" } }, h("h3", "Last 30 days"), h("div.grow"),
    h("span.faint", h("i.key.c"), " Claude  ", h("i.key.o"), " ChatGPT  · busiest day " + money(peak))), chart, ticks)

  // Breakdown tables with a share bar, for the chosen period.
  const table = (title, obj, labelName, nameOf = k => k) => {
    const rows = Object.entries(obj).sort((a, b) => b[1].usd - a[1].usd || b[1].requests - a[1].requests)
    if (!rows.length) return
    const t = h("table", h("tr", h("th", labelName), h("th.num", "Cost"), h("th", "Share"), h("th.num", "Requests"), h("th.num", "Tokens in"), h("th.num", "From cache"), h("th.num", "Tokens out"), h("th.num", "Saved")))
    for (const [k, v] of rows) {
      const share = sel.usd ? v.usd / sel.usd : 0
      t.append(h("tr", { style: { cursor: "pointer" }, title: "Show these requests below", onclick: () => { filter = k; drawRecent() } }, h("td", nameOf(k)), h("td.num", money(v.usd)), h("td", h("div.sharebar", h("i", { style: { width: 100 * share + "%" } })), h("span.faint", ` ${Math.round(100 * share)}%`)),
        h("td.num", num(v.requests)), h("td.num", kTok(tin(v))), h("td.num", tin(v) ? Math.round(100 * v.cacheRead / tin(v)) + "%" : "-"), h("td.num", kTok(v.out)), h("td.num", v.saved ? money(v.saved) : "-")))
    }
    el.append(h("h3", { style: { margin: "20px 0 4px" } }, `${title}, ${label.toLowerCase()}`), t)
  }
  table("By AI", s.byProvider, "AI", k => k === "openai" ? "ChatGPT" : k === "claude" ? "Claude" : k)
  table("By model", s.byModel, "Model")
  table("By kind of job", s.byKind, "Job")
  table("By project", s.byGame, "Project")

  // Tips worked out from the numbers.
  const tips = []
  const dear = Object.entries(s.byModel).sort((a, b) => b[1].usd - a[1].usd)[0]
  if (dear && sel.usd > 0 && dear[1].usd / sel.usd > 0.7 && /opus|gpt-5(?!.*mini)/i.test(dear[0])) tips.push(`${dear[0]} is ${Math.round(100 * dear[1].usd / sel.usd)}% of the cost. Quick jobs (rules text, wording, small edits) cost far less on a smaller model; pick it in the chat's model menu.`)
  if (tin(sel) > 200000 && sel.cacheRead / tin(sel) < 0.3) tips.push("Under 30% of input came from the cache. Long chats that keep switching projects or skills miss it; a new chat per task keeps the cache warm.")
  const opt = s.byKind["prompt optimizer"]
  if (opt && opt.usd > sel.usd * 0.1) tips.push("The prompt optimizer is over 10% of the cost. Set it to a smaller model, or to \"button\" so it runs only when asked (Settings).")
  if (tips.length) el.append(h("h3", { style: { margin: "20px 0 4px" } }, "Ways to spend less"), h("ul.tips", tips.map(t => h("li", t))))

  // Latest requests in the period, filterable by any name from the tables.
  const box = h("div")
  const drawRecent = () => {
    clear(box)
    const list = s.recent.filter(r => !filter || [r.model, r.kind, r.game || "(no project)", r.provider].includes(filter))
    const t = h("table", h("tr", h("th", "When"), h("th", "Model"), h("th", "Job"), h("th", "Project"), h("th.num", "In"), h("th.num", "Cached"), h("th.num", "Out"), h("th.num", "Cost")))
    for (const r of list) t.append(h("tr", h("td.muted", new Date(r.t).toLocaleString()), h("td", r.model), h("td", r.kind), h("td", r.game || "-"), h("td.num", kTok((r.in || 0) + (r.cacheWrite || 0))), h("td.num", kTok(r.cacheRead || 0)), h("td.num", kTok(r.out || 0)), h("td.num", r.usd == null ? "no price" : money(r.usd))))
    box.append(h("div.row", { style: { margin: "20px 0 4px" } }, h("h3", "Latest requests"), filter ? h("span.chip", filter, " ", h("button.link", { onclick: () => { filter = ""; drawRecent() } }, "✕")) : h("span.faint", "click a row above to filter")),
      list.length ? t : h("div.muted", "None in this period."))
  }
  drawRecent()
  el.append(box)
}
