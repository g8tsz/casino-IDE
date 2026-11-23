// Audit: Engine's approval checklist run over the game before submission. Failures first, evidence opens in the editor.
import * as api from "./api.js"
import { h, clear, toast, ago } from "./ui.js"
import { app, refreshGame } from "./main.js"
import { openFile } from "./files.js"
import * as chat from "./chat.js"

const ORDER = ["FAIL", "AT RISK", "NEEDS A HUMAN", "PASS", "N/A"]
const CLS = { PASS: "PASS", FAIL: "FAIL", "AT RISK": "RISK", "NEEDS A HUMAN": "HUMAN", "N/A": "" }
let filter = "open"

export async function render(el) {
  el.append(h("h2", "Audit"), h("div.sub", "Everything a Stake Engine reviewer would raise, checked before you submit: RGS flow, bet levels, currency, rules, social wording, replay, responsive, and the math files."))
  if (!app.game) return el.append(h("div.muted", "Pick a game at the top first."))
  const body = h("div.stack"); el.append(body)
  const draw = report => {
    clear(body)
    const run = h("button.btn.primary", { onclick: async () => { run.disabled = true; run.textContent = "Checking…"; try { draw(await api.post("/audit", { game: app.game })); refreshGame() } catch (e) { toast(e.message); run.disabled = false } } }, report ? "Run again" : "Run the audit")
    const deep = h("button.btn", { title: "The AI works through Engine's full self-check prompt on this game, read-only", onclick: async () => {
      const { prompt } = await api.get("/audit/prompt")
      chat.ask(`${prompt}\n\n---\nThe game to review is the folder \`${app.game}\` in the workspace. Start with run_audit and math_stats for the code checks and the math numbers, then read the frontend to settle what they could not. Do not run the game.`, { send: true, kind: "audit", mode: "ask", label: `Deep review of ${app.game} against Engine's approval guidelines` })
    } }, "Deep review with AI")
    body.append(h("div.row", run, deep, report && h("button.btn", { onclick: async () => { const { markdown } = await api.get("/audit/md", { game: app.game }); await navigator.clipboard.writeText(markdown); toast("Report copied as Markdown.") } }, "Copy report"),
      report && h("button.btn", { onclick: async () => { const { markdown } = await api.get("/audit/md", { game: app.game }); await api.post("/fs/write", { path: `${app.game}/AUDIT_REPORT.md`, text: markdown }); toast(`Saved ${app.game}/AUDIT_REPORT.md`) } }, "Save report to game"),
      report && h("span.muted", "Checked " + ago(report.at))))
    if (!report) return body.append(h("div.muted", "Not audited yet. The audit reads code and math files only; it does not run the game."))
    const c = report.counts
    body.append(h("div.banner." + (c.FAIL ? "bad" : c["AT RISK"] ? "warn" : "ok"), h("div", h("b", c.FAIL ? `${c.FAIL} failure${c.FAIL > 1 ? "s" : ""} a reviewer would raise` : c["AT RISK"] ? "No failures; some items are at risk" : "No failures found in code"),
      `${c.PASS} pass · ${c.FAIL} fail · ${c["AT RISK"]} at risk · ${c["NEEDS A HUMAN"]} for a person · ${c["N/A"]} not applicable. Code reading only: the game was not run.`)))
    const seg = h("div.seg")
    for (const [id, label] of [["open", "To fix and check"], ["all", "Everything"]]) seg.append(h("button" + (filter === id ? ".on" : ""), { onclick: () => { filter = id; draw(report) } }, label))
    body.append(seg)
    const list = h("div")
    const items = [...report.items].sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict)).filter(it => filter === "all" || !["PASS", "N/A"].includes(it.verdict))
    for (const it of items) {
      const fixable = it.verdict === "FAIL" || it.verdict === "AT RISK"
      list.append(h("div.item", h("div.id", /^\d+$/.test(it.id) ? `[${it.id}]` : ""), h("div", h("span.tag." + CLS[it.verdict], it.verdict)),
        h("div", h("div", { style: { fontWeight: 600 } }, it.title), h("div", it.found), it.fix && h("div.muted", (fixable ? "Fix: " : it.verdict === "NEEDS A HUMAN" ? "Check: " : "") + it.fix),
          it.evidence.map(e => h("span.evi", { title: e.text, onclick: () => openFile(e.file, e.line) }, `${e.file}:${e.line}  ${e.text}`))),
        fixable ? h("button.btn.small", { onclick: () => chat.ask(`Fix this audit finding in ${app.game}.\n\n[${it.id}] ${it.title}: ${it.verdict}\nFound: ${it.found}\nSuggested fix: ${it.fix}\nEvidence: ${it.evidence.map(e => `${e.file}:${e.line}`).join(", ") || "none"}\n\nRead the code first, make the smallest change that fixes it on every path (base game, bonus, replay, mobile), then run run_audit again and tell me the new verdict.`, { send: true, kind: "audit", label: `Fix [${it.id}] ${it.title}` }) }, "Fix with AI") : h("span")))
    }
    body.append(list.childElementCount ? list : h("div.muted", "Nothing open."))
  }
  draw(await api.get("/audit", { game: app.game }))
}
