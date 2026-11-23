// Audit: Engine's approval checklist over the game before submission. "Run the audit" reads code and math;
// "Run it too" also plays the game on the local game server and settles what code reading cannot.
import * as api from "./api.js"
import { h, clear, toast, ago, modal } from "./ui.js"
import { app, refreshGame } from "./main.js"
import { openFile } from "./files.js"
import * as chat from "./chat.js"

const ORDER = ["FAIL", "AT RISK", "NEEDS A HUMAN", "PASS", "N/A"]
const CLS = { PASS: "PASS", FAIL: "FAIL", "AT RISK": "RISK", "NEEDS A HUMAN": "HUMAN", "N/A": "" }
let filter = "open"
const token = new URLSearchParams(location.search).get("t") || ""
const shotUrl = (name, at) => `/api/audit/shot?game=${encodeURIComponent(app.game)}&name=${encodeURIComponent(name)}&v=${encodeURIComponent(at || "")}` + (token ? "&t=" + token : "")

export async function render(el) {
  el.append(h("h2", "Audit"), h("div.sub", "Everything a Stake Engine reviewer would raise, checked before you submit: RGS flow, bet levels, currency, rules, social wording, replay, responsive, and the math files."))
  if (!app.game) return el.append(h("div.muted", "Open a project first."))
  const body = h("div.stack"); el.append(body)
  const draw = (report, note) => {
    clear(body)
    const busy = text => { run.disabled = live.disabled = true; status.textContent = text }
    const run = h("button.btn.primary", { onclick: async () => { busy("Reading code and math…"); try { draw(await api.post("/audit", { game: app.game })); refreshGame() } catch (e) { toast(e.message); draw(report) } } }, report ? "Run again" : "Run the audit")
    const live = h("button.btn", { title: "Plays the game on the local game server in a hidden window: checks the wallet calls, a zero balance, changed bet levels, a bad rgs_url, scrolling, and takes a screenshot at each review size. About two minutes.", disabled: !app.info?.frontend, onclick: async () => {
      busy("Starting the run…")
      try {
        let got = null, err = null
        await api.stream("/audit/run", { game: app.game }, ev => { if (ev.type === "progress") status.textContent = ev.text + "…"; else if (ev.type === "done") got = ev.report; else if (ev.type === "error") err = ev.text })
        if (err) { toast(err, 7000); return draw(report, err) }
        draw(got); refreshGame()
      } catch (e) { toast(e.message, 7000); draw(report, e.message) }
    } }, "Run it too")
    const status = h("span.muted", report ? "Checked " + ago(report.ranAt || report.at) : "")
    const deep = h("button.btn", { title: "The AI works through Engine's full self-check prompt on this game, read-only", onclick: async () => {
      const { prompt } = await api.get("/audit/prompt")
      chat.ask(`${prompt}\n\n---\nThe game to review is the folder \`${app.game}\` in the workspace. Start with run_audit and math_stats for the code checks and the math numbers, then read the frontend to settle what they could not. Do not run the game.`, { send: true, kind: "audit", mode: "ask", label: `Deep review of ${app.game} against Engine's approval guidelines` })
    } }, "Deep review with AI")
    const notesBtn = h("button.btn", { title: "Tell the audit how to drive this game: how to leave the intro, how to bet, and where the autoplay and bonus buttons are. With those it also checks that one press of autoplay or bonus places no bet.", onclick: async () => { const r = await api.post("/audit/notes", { game: app.game }); openFile(r.path) } }, "Driver notes")
    body.append(h("div.row", run, live, notesBtn, deep, report && h("button.btn", { onclick: async () => { const { markdown } = await api.get("/audit/md", { game: app.game }); await navigator.clipboard.writeText(markdown); toast("Report copied as Markdown.") } }, "Copy report"),
      report && h("button.btn", { onclick: async () => { const { markdown } = await api.get("/audit/md", { game: app.game }); await api.post("/fs/write", { path: `${app.game}/AUDIT_REPORT.md`, text: markdown }); toast(`Saved ${app.game}/AUDIT_REPORT.md`) } }, "Save report to game"), status))
    if (note) body.append(h("div.banner.warn", h("div", h("b", "The run did not finish"), note)))
    if (!report) return body.append(h("div.muted", "Not audited yet. \"Run the audit\" reads code and math files. \"Run it too\" also plays the game (needs the local game server: start it from Preview)."))
    const c = report.counts
    const how = report.ran ? (report.betPlaced ? "Code reading plus a run on the local game server." : "Code reading plus a run, but the runner could not place a bet, so the bet checks are from code only.") : "Code reading only: the game was not run."
    body.append(h("div.banner." + (c.FAIL ? "bad" : c["AT RISK"] ? "warn" : "ok"), h("div", h("b", c.FAIL ? `${c.FAIL} failure${c.FAIL > 1 ? "s" : ""} a reviewer would raise` : c["AT RISK"] ? "No failures; some items are at risk" : "No failures found"),
      `${c.PASS} pass · ${c.FAIL} fail · ${c["AT RISK"]} at risk · ${c["NEEDS A HUMAN"]} for a person · ${c["N/A"]} not applicable. ${how}`)))
    const seg = h("div.seg")
    for (const [id, label] of [["open", "To fix and check"], ["all", "Everything"]]) seg.append(h("button" + (filter === id ? ".on" : ""), { onclick: () => { filter = id; draw(report) } }, label))
    body.append(seg)
    const list = h("div")
    const items = [...report.items].sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict)).filter(it => filter === "all" || !["PASS", "N/A"].includes(it.verdict))
    for (const it of items) {
      const fixable = it.verdict === "FAIL" || it.verdict === "AT RISK"
      list.append(h("div.item", h("div.id", /^\d+$/.test(it.id) ? `[${it.id}]` : ""), h("div", h("span.tag." + CLS[it.verdict], it.verdict), it.ran && h("div.faint", { style: { fontSize: "11px", marginTop: "3px" } }, "ran it")),
        h("div", h("div", { style: { fontWeight: 600 } }, it.title), h("div", it.found), it.fix && h("div.muted", (fixable ? "Fix: " : it.verdict === "NEEDS A HUMAN" ? "Check: " : "") + it.fix),
          (it.evidence || []).map(e => h("span.evi", { title: e.text, onclick: () => openFile(e.file, e.line) }, `${e.file}:${e.line}  ${e.text}`)),
          it.shots?.length ? h("div.row", { style: { marginTop: "6px" } }, it.shots.map(n => h("img.thumb", { src: shotUrl(n, report.ranAt), title: n + " (click to enlarge)", onclick: () => modal([h("h2", n), h("img", { src: shotUrl(n, report.ranAt), style: { maxWidth: "100%" } })]) }))) : null),
        fixable ? h("button.btn.small", { onclick: () => chat.ask(`Fix this audit finding in ${app.game}.\n\n[${it.id}] ${it.title}: ${it.verdict}\nFound: ${it.found}\nSuggested fix: ${it.fix}\nEvidence: ${(it.evidence || []).map(e => `${e.file}:${e.line}`).join(", ") || "none"}\n\nRead the code first, make the smallest change that fixes it on every path (base game, bonus, replay, mobile), then run run_audit again and tell me the new verdict.`, { send: true, kind: "audit", label: `Fix [${it.id}] ${it.title}` }) }, "Fix with AI") : h("span")))
    }
    body.append(list.childElementCount ? list : h("div.muted", "Nothing open."))
  }
  draw(await api.get("/audit", { game: app.game }))
}
