// Settings: connect Claude and ChatGPT, choose which model does which job, prices, budget, approvals, fun rules.
import * as api from "./api.js"
import { h, clear, toast } from "./ui.js"
import { app, refreshSpend } from "./main.js"
import * as chat from "./chat.js"

export async function render(el) {
  const s = await api.get("/settings"); app.state.settings = s
  const redraw = async () => { app.state = await api.get("/state"); chat.refreshModels(); clear(el); render(el) }
  const savePatch = async patch => { await api.post("/settings", patch); toast("Saved."); await redraw(); refreshSpend() }
  el.append(h("h2", "Settings"), h("div.sub", "Keys stay on this PC" + (s.encrypted ? ", encrypted by Windows." : ". In the desktop app they are encrypted by Windows; in a browser they are stored in your user profile.")))

  // --- connections ---
  const keyRow = (provider, label, hint) => {
    const input = h("input", { type: "password", placeholder: s.keyStatus[provider] ? "Key " + s.keyStatus[provider] + ". Paste a new one to replace it." : hint, style: { flex: 1, minWidth: "260px" }, autocomplete: "off" })
    return h("div.row", h("div", { style: { width: "90px", fontWeight: 600 } }, label), h("span." + (s.keyStatus[provider] ? "ok" : "muted"), { style: { width: "150px" } }, s.keyStatus[provider] ? "Connected" : "Not connected"), input,
      h("button.btn", { onclick: async () => { if (!input.value.trim()) return toast("Paste the key into the box first."); await api.post("/settings/key", { provider, key: input.value }); toast(label + " key saved."); redraw() } }, "Save key"),
      s.keyStatus[provider].startsWith("saved") && h("button.btn.danger", { onclick: async () => { await api.post("/settings/key", { provider, key: "" }); redraw() } }, "Remove"),
      h("button.btn", { title: "Ask the provider which models this key can use", onclick: async () => {
        try { const list = await api.get("/models/live", { provider }); const known = new Set(s.models.map(m => m.id)); const fresh = list.filter(m => !known.has(m.id))
          toast(`${list.length} models on this key` + (fresh.length ? `; not in your list: ${fresh.slice(0, 6).map(m => m.id).join(", ")}` : "; all the ones you use are listed."), 7000) } catch (e) { toast(e.message, 6000) }
      } }, "Test"))
  }
  el.append(h("div.card.stack", h("h3", "Connect your AIs"), keyRow("claude", "Claude", "Anthropic API key (sk-ant-…)"), keyRow("openai", "ChatGPT", "OpenAI API key (sk-…)")))

  // --- routing ---
  const jobs = [["math", "Math and balancing"], ["audit", "Audit and review"], ["code", "Code and building"], ["text", "Rules text and wording"], ["quick", "Quick questions"]]
  const routes = { ...s.routes }
  const grid = h("div.form", { style: { gridTemplateColumns: "190px 280px" } })
  for (const [k, label] of jobs) grid.append(h("label", label), h("select", { onchange: e => { routes[k] = e.target.value } }, s.models.map(m => h("option", { value: m.id, selected: routes[k] === m.id }, m.label))))
  const effort = h("select", ["low", "medium", "high", "xhigh", "max"].map(e => h("option", { value: e, selected: s.effort === e }, e)))
  grid.append(h("label", { title: "How hard Claude thinks before answering. Higher costs more tokens. Medium suits most work; use high or above for hard math or tricky bugs." }, "Claude thinking effort"), effort)
  el.append(h("div.card.stack", { style: { marginTop: "12px" } }, h("h3", "Auto: which model does which job"), h("div.muted", "With the chat set to Auto, the job decides the model. Pick any model by hand in the chat to override."), grid,
    h("div", h("button.btn.primary", { onclick: () => savePatch({ routes, effort: effort.value }) }, "Save"))))

  // --- prompt optimizer ---
  const po = s.promptOptimizer || { mode: "button", model: "claude-haiku-5-5" }
  const poMode = h("select", [["off", "Off"], ["button", "Hints and an Improve button"], ["ask", "Rewrite every message, then let me choose"]].map(([v, l]) => h("option", { value: v, selected: po.mode === v }, l)))
  const poModel = h("select", s.models.map(m => h("option", { value: m.id, selected: po.model === m.id }, m.label)))
  el.append(h("div.card.stack", { style: { marginTop: "12px" } }, h("h3", "Prompt optimizer"),
    h("div.muted", { style: { maxWidth: "640px" } }, "Hints under the chat box are free checks on what you type. Improve sends your message to a small model, which makes it clearer and shorter; you see yours and the rewrite side by side and pick one. Each rewrite is one small request, shown in AI spend. Start a message with * to send it exactly as typed."),
    h("div.form", { style: { gridTemplateColumns: "190px 320px" } }, h("label", "When"), poMode, h("label", { title: "Used if its key is set; otherwise the cheapest model you have a key for." }, "Model that rewrites"), poModel),
    h("div", h("button.btn.primary", { onclick: () => savePatch({ promptOptimizer: { mode: poMode.value, model: poModel.value } }) }, "Save"))))

  // --- models + prices ---
  const models = s.models.map(m => ({ ...m }))
  const mt = h("table")
  const drawModels = () => {
    clear(mt).append(h("tr", h("th", "Model id"), h("th", "Name"), h("th", "From"), h("th", "Input $/1M"), h("th", "Output $/1M"), h("th", "Cached input $/1M"), h("th", "Cache write $/1M"), h("th", "")))
    models.forEach((m, i) => {
      const cell = (key, w0, type = "number", w = type === "number" ? 68 : w0 - 20) => h("input", { type: type === "number" ? "number" : "text", step: "0.001", value: m[key] ?? "", style: { width: w + "px" }, onchange: e => { m[key] = type === "number" ? Number(e.target.value) : e.target.value; delete m.unverified } })
      mt.append(h("tr", h("td", cell("id", 170, "text")), h("td", cell("label", 150, "text")), h("td", h("select", { onchange: e => { m.provider = e.target.value } }, ["claude", "openai"].map(p => h("option", { value: p, selected: m.provider === p }, p === "claude" ? "Claude" : "ChatGPT")))),
        h("td", cell("in", 80)), h("td", cell("out", 80)), h("td", cell("cacheRead", 80)), h("td", cell("cacheWrite", 80)), h("td", m.unverified && h("span.warn", { title: "Starting value only. Check it against the provider's price page." }, "check price "), h("button.link", { onclick: () => { models.splice(i, 1); drawModels() } }, "Remove"))))
    })
  }
  drawModels()
  el.append(h("div.card.stack", { style: { marginTop: "12px" } }, h("h3", "Models and prices"), h("div.muted", "Spend is tokens times these prices. Claude prices are Anthropic's list prices. The ChatGPT rows are starting values: check them against OpenAI's price page, and add the models you use."), h("div", { style: { overflowX: "auto" } }, mt),
    h("div.row", h("button.btn", { onclick: () => { models.push({ id: "", label: "", provider: "openai", in: 0, out: 0, cacheRead: 0, cacheWrite: 0 }); drawModels() } }, "Add a model"), h("button.btn.primary", { onclick: () => savePatch({ models: models.filter(m => m.id) }) }, "Save models"))))

  // --- image generation ---
  const ip = { textIn: "", imageIn: "", imageOut: "", ...(s.imagePrices || {}) }
  const imModel = h("input", { type: "text", value: s.imageModel, style: { width: "230px" }, list: "immodels" })
  const imQual = h("select", ["low", "medium", "high"].map(v => h("option", { value: v, selected: s.imageQuality === v }, v)))
  const priceIn = k => h("input", { type: "number", step: "any", min: 0, value: ip[k], placeholder: "not set", style: { width: "90px" }, onchange: e => { ip[k] = e.target.value } })
  el.append(h("div.card.stack", { style: { marginTop: "12px" } }, h("h3", "Image generation (ChatGPT)"),
    h("div.muted", "Used by the Art panel and when you ask the chat to generate art. Uses your OpenAI key. Image prices are not filled in: copy them from OpenAI's price page, or image cost shows as \"not priced\"."),
    h("datalist", { id: "immodels" }, ["gpt-image-2.5-sunburst", "gpt-image-2.5-flare", "gpt-image-2.6-sunburst", "gpt-image-2.6-flare", "gpt-image-2", "chatgpt-image-latest"].map(v => h("option", { value: v }))),
    h("div.row", h("span", "Model"), imModel, h("span", "Default quality"), imQual),
    h("div.row", h("span", "Prices, $ per 1M tokens:"), h("span.muted", "text in"), priceIn("textIn"), h("span.muted", "image in"), priceIn("imageIn"), h("span.muted", "image out"), priceIn("imageOut")),
    h("div", h("button.btn.primary", { onclick: () => {
      const set = ["textIn", "imageIn", "imageOut"].some(k => ip[k] !== "")
      savePatch({ imageModel: imModel.value.trim() || "gpt-image-2.5-sunburst", imageQuality: imQual.value, imagePrices: set ? { textIn: Number(ip.textIn) || 0, imageIn: Number(ip.imageIn) || 0, imageOut: Number(ip.imageOut) || 0 } : null })
    } }, "Save"))))

  // --- budget + approvals ---
  const budget = h("input", { type: "number", min: 0, step: 1, value: s.monthlyBudget, style: { width: "100px" } })
  const aw = h("input", { type: "checkbox", checked: s.autoApproveWrites }), ac = h("input", { type: "checkbox", checked: s.autoApproveCommands })
  el.append(h("div.card.stack", { style: { marginTop: "12px" } }, h("h3", "Budget and approvals"),
    h("div.row", h("span", "Monthly AI budget, USD"), budget, h("span.muted", "0 means no budget. Going over shows a warning; it does not stop the AI.")),
    h("label.row", aw, "Let the AI write and edit files without asking each time"), h("label.row", ac, "Let the AI run commands without asking each time"),
    h("div", h("button.btn.primary", { onclick: () => savePatch({ monthlyBudget: Number(budget.value) || 0, autoApproveWrites: aw.checked, autoApproveCommands: ac.checked }) }, "Save"))))

  // --- fun rules ---
  const fun = { ...app.state.defaultFun, ...(s.funRules || {}) }
  const labels = { hitMin: "Hit rate, lowest", hitMax: "Hit rate, highest", evenOneIn: "Bet back or more: 1 in", tenOneIn: "10x or more: 1 in", hundredOneIn: "100x or more: 1 in", maxSpinOneIn: "Max win on a spin: 1 in", maxBuyOneIn: "Max win on a buy: 1 in",
    topHeavyMax: "Return from 1,000x+ wins, most", crumbsMax: "Return from under-1x wins, most", buyZeroMax: "Buy pays nothing, most", buyBackMin: "Buy pays cost back, least", stdMin: "Swing, lowest (bets)", stdMax: "Swing, highest (bets)" }
  const fg = h("div.form", { style: { gridTemplateColumns: "230px 130px 230px 130px" } })
  for (const k of Object.keys(labels)) fg.append(h("label", labels[k]), h("input", { type: "number", step: "any", value: fun[k], onchange: e => { fun[k] = Number(e.target.value) } }))
  el.append(h("div.card.stack", { style: { marginTop: "12px" } }, h("h3", "Fun rules for the Maths panel"), h("div.muted", "Our own targets for feel. Shares are written as fractions: 0.25 is 25%."), fg,
    h("div.row", h("button.btn.primary", { onclick: () => savePatch({ funRules: fun }) }, "Save"), h("button.btn", { onclick: () => savePatch({ funRules: null }) }, "Back to the defaults"))))

  // --- workspace ---
  const wsIn = h("input", { type: "text", value: s.workspace, placeholder: app.state.workspace, style: { flex: 1 } })
  const dataIn = h("input", { type: "text", value: s.nextDataDir, style: { flex: 1 } })
  const roots = h("input", { type: "text", value: (s.skillRoots || []).join("; "), placeholder: "Extra skill folders, separated by ;", style: { flex: 1 } })
  el.append(h("div.card.stack", { style: { marginTop: "12px" } }, h("h3", "Folders"), h("div.row", h("span", { style: { width: "120px" } }, "Games folder"), wsIn), h("div.row", h("span", { style: { width: "120px" } }, "More skills"), roots),
    h("div.row", h("span", { style: { width: "120px" } }, "Saved data"), dataIn, h("button.btn", { onclick: async () => {
      try { const r = await api.post("/settings/datadir", { path: dataIn.value }); toast(`Copied to ${r.dataDir}. Close and reopen Casino Studio to start using it.`, 8000); redraw() } catch (e) { toast(e.message, 7000) }
    } }, "Move here")),
    h("div.muted", s.nextDataDir !== s.dataDir ? `Saved data moves to ${s.nextDataDir} the next time the app starts. Right now it is still using ${s.dataDir}.` : "Saved data is your settings, API keys, saved chats, spend history and audit results."),
    h("div", h("button.btn.primary", { onclick: () => savePatch({ workspace: wsIn.value.trim(), skillRoots: roots.value.split(";").map(x => x.trim()).filter(Boolean) }) }, "Save"))))
}
