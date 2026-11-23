// Skills: every skill the studio has, readable here and usable by the AI (it loads them by name; attach one to force it).
import * as api from "./api.js"
import { h, clear } from "./ui.js"
import * as chat from "./chat.js"

let all = null, picked = null, query = "", onlyCasino = true

export async function render(el) {
  el.classList.add("flush")
  const listEl = h("div", { style: { overflow: "auto", flex: 1 } }), docEl = h("div.pane")
  const search = h("input", { type: "text", placeholder: "Search skills", value: query, style: { width: "100%" }, oninput: e => { query = e.target.value; drawList() } })
  el.append(h("div", { style: { width: "320px", flex: "none", borderRight: "1px solid var(--line)", display: "flex", flexDirection: "column" } },
    h("div.searchbox.stack", { style: { gap: "6px" } }, search, h("label.row.muted", { style: { gap: "6px" } }, h("input", { type: "checkbox", checked: onlyCasino, onchange: e => { onlyCasino = e.target.checked; drawList() } }), "Casino skills only")), listEl), docEl)
  all ||= await api.get("/skills")
  const show = async name => {
    picked = name; drawList()
    const s = await api.get("/skill", { name })
    clear(docEl).append(h("div.row", h("h2", s.name), h("span.tag", s.source), h("div.grow"), h("button.btn.primary", { onclick: () => chat.attachSkill(s.name) }, "Use in next message")),
      h("div.muted", { style: { margin: "6px 0 14px" } }, s.file), s.refs.length ? h("div.muted", { style: { marginBottom: "12px" } }, "Reference files: " + s.refs.join(", ")) : null, h("div.doc", s.text))
  }
  function drawList() {
    clear(listEl)
    const q = query.toLowerCase()
    const shown = all.filter(s => (!onlyCasino || s.casino) && (!q || (s.name + " " + s.description).toLowerCase().includes(q)))
    listEl.append(h("div.hit.faint", `${shown.length} of ${all.length} skills`))
    for (const s of shown) listEl.append(h("div.skill" + (picked === s.name ? ".on" : ""), { onclick: () => show(s.name) }, h("b", s.name), h("small", s.description), h("small.faint", s.source)))
  }
  drawList()
  if (picked) show(picked); else docEl.append(h("h2", "Skills"), h("div.sub.muted", { style: { marginTop: "6px", maxWidth: "560px" } },
    "These are the studio's skills for casino work: math, mechanics, audit, audio, UI, rules text, the kit guides. The AI sees the list on every message and loads the one that fits the job. Open one to read it, or attach it to your next message to make sure it is used."))
}
