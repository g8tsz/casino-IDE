// Wiki: the studio's shared knowledge, kept as plain Markdown notes in _studio-wiki (opens as an Obsidian vault).
// The AI searches it and saves lasting lessons to it; here you browse, add pages, check links and ingest sources.
import * as api from "./api.js"
import { h, clear, md, toast, modal, closeModal } from "./ui.js"
import { openFile } from "./files.js"
import * as chat from "./chat.js"

let data = null, picked = null, query = "", kind = ""
const KINDS = [["", "All"], ["concept", "Concepts"], ["entity", "Entities"], ["source", "Sources"], ["question", "Questions"]]

export async function render(el) {
  el.classList.add("flush")
  const listEl = h("div", { style: { overflow: "auto", flex: 1 } }), page = h("div.pane")
  const search = h("input", { type: "text", placeholder: "Search the wiki", value: query, style: { width: "100%" }, oninput: e => { query = e.target.value; drawList() } })
  const seg = h("div.presets")
  el.append(h("div", { style: { width: "300px", flex: "none", borderRight: "1px solid var(--line)", display: "flex", flexDirection: "column" } }, h("div.searchbox.stack", { style: { gap: "6px" } }, search, seg), listEl), page)
  data = await api.get("/wiki/list")

  const show = async name => {
    const p = await api.get("/wiki/page", { name }).catch(() => null)
    if (!p) return toast("That page does not exist yet.")
    picked = p.name; drawList()
    const body = h("div.msg.ai.wikibody")
    // [[Page]] and [[Page|label]] become links to other pages; missing ones are marked.
    body.innerHTML = md(p.body).replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_, target, label) => `<a href="#" data-wiki="${target.trim()}"${p.missing.some(m => m.toLowerCase() === target.trim().toLowerCase()) ? ' class="deadlink" title="No page with this name yet"' : ""}>${label || target}</a>`)
    body.onclick = e => { const a = e.target.closest("a[data-wiki]"); if (a) { e.preventDefault(); show(a.dataset.wiki) } }
    clear(page).append(h("div.row", h("h2", p.title), h("span.tag", p.type), p.status && h("span.muted", p.status), h("div.grow"),
        h("button.btn", { onclick: () => openFile(p.path) }, "Edit"),
        h("button.btn", { onclick: () => chat.ask(`Read the wiki page ${p.path} and `, {}) }, "Ask AI about this")),
      h("div.muted", { style: { margin: "4px 0 12px", fontSize: "12px" } }, [p.updated && "Updated " + p.updated, p.tags.length && p.tags.map(t => "#" + t).join(" ")].filter(Boolean).join(" · ")),
      body,
      p.backlinks.length ? h("div", { style: { marginTop: "18px" } }, h("h3", "Linked from"), h("div.row", { style: { marginTop: "6px" } }, p.backlinks.map(b => h("button.btn.small", { onclick: () => show(b.name) }, b.title)))) : "")
  }
  function drawList() {
    clear(seg); for (const [k, label] of KINDS) seg.append(h("button.btn.small" + (kind === k ? ".primary" : ""), { onclick: () => { kind = k; drawList() } }, label))
    clear(listEl)
    const q = query.toLowerCase()
    const shown = data.pages.filter(p => p.type !== "meta" && (!kind || p.type === kind) && (!q || (p.title + " " + p.tags.join(" ")).toLowerCase().includes(q)))
    listEl.append(h("div.hit.faint", `${shown.length} page${shown.length === 1 ? "" : "s"}`))
    for (const p of shown) listEl.append(h("div.skill" + (picked === p.name ? ".on" : ""), { onclick: () => show(p.name) }, h("b", p.title), h("small", [p.type, p.updated, p.backlinks ? p.backlinks + " link" + (p.backlinks > 1 ? "s" : "") + " in" : ""].filter(Boolean).join(" · "))))
    if (q.length > 2) api.get("/wiki/search", { q }).then(hits => { if (query.toLowerCase() !== q || !hits.length) return; listEl.append(h("div.hit.faint", "Mentioned in")); for (const x of hits) listEl.append(h("div.skill", { onclick: () => show(x.name) }, h("b", x.title), h("small", x.snippet))) })
  }
  const newPage = () => {
    const title = h("input", { type: "text", placeholder: "Page title" }), type = h("select", KINDS.slice(1).map(([k, l]) => h("option", { value: k }, l.replace(/s$/, "").replace("Entitie", "Entity"))))
    const tags = h("input", { type: "text", placeholder: "tags, comma separated" }), body = h("textarea", { style: { width: "100%", height: "180px" }, placeholder: "Write in Markdown. Link other pages as [[Page Name]]." }), err = h("div.bad")
    modal([h("h2", "New wiki page"), h("div.form", h("label", "Title"), title, h("label", "Kind"), type, h("label", "Tags"), tags), h("div", { style: { marginTop: "10px" } }, body), err,
      h("div.row", { style: { justifyContent: "flex-end", marginTop: "10px" } }, h("button.btn", { onclick: closeModal }, "Cancel"), h("button.btn.primary", { onclick: async () => {
        try { const r = await api.post("/wiki/save", { title: title.value, type: type.value, tags: tags.value, body: body.value, summary: body.value.split("\n")[0] }); closeModal(); data = await api.get("/wiki/list"); show(r.name) } catch (e) { err.textContent = e.message }
      } }, "Save"))])
    title.focus()
  }
  const check = async () => {
    const r = await api.get("/wiki/lint")
    const row = (label, items, fmt) => items.length ? h("div", { style: { marginBottom: "10px" } }, h("b", `${label} (${items.length})`), h("div.muted", items.slice(0, 30).map(fmt).join(", ") + (items.length > 30 ? ", …" : ""))) : null
    const clean = !r.dead.length && !r.orphans.length && !r.incomplete.length && !r.empty.length
    modal([h("h2", "Wiki check"), h("p.muted", `${r.pages} pages. ${r.inbox.length} file${r.inbox.length === 1 ? "" : "s"} waiting in the inbox.`),
      clean ? h("div.ok", "No dead links, orphan pages, missing headers or empty pages.") : null,
      row("Links to pages that do not exist", r.dead, d => `${d.page} → ${d.link}`), row("Pages nothing links to", r.orphans, x => x), row("Pages missing header fields", r.incomplete, x => `${x.page} (${x.missing.join(", ")})`), row("Empty pages", r.empty, x => x),
      h("div.row", { style: { justifyContent: "flex-end" } }, !clean && h("button.btn", { onclick: () => { closeModal(); chat.ask("Run a health pass on the studio wiki: for each dead link either create the missing page with wiki_save or fix the link, link orphan pages from a related page, and fill empty pages or tell me which to delete. Show me each change.", { send: true, kind: "text", label: "Fix the wiki's dead links and orphan pages" }) } }, "Have the AI fix these"), h("button.btn.primary", { onclick: closeModal }, "Close"))])
  }
  const ingest = async () => {
    const r = await api.get("/wiki/lint")
    if (!r.inbox.length) return toast(`Nothing in ${data.vault}/inbox. Drop documents, notes or Stake feedback there first.`, 6000)
    chat.ask(`Ingest the studio wiki inbox. For each file in ${data.vault}/inbox (${r.inbox.slice(0, 20).join(", ")}): read it, save one source page summarising it with wiki_save (type source), then save or update the concept and entity pages it informs, linking them with [[Page Name]] and citing the source page. Check existing pages with wiki_search first so nothing is duplicated. Keep contradictions visible with both sources. Do not delete anything from the inbox.`, { send: true, kind: "text", label: `Ingest ${r.inbox.length} file${r.inbox.length === 1 ? "" : "s"} from the wiki inbox` })
  }
  clear(page).append(h("h2", "Studio wiki"), h("div.sub.muted", { style: { margin: "6px 0 14px", maxWidth: "620px" } },
      `What the studio has learned across every game, as plain notes in ${data.vault} (open that folder in Obsidian to see the graph). The AI searches it before answering how the studio does things and saves lasting lessons to it, with your approval each time.`),
    h("div.row", h("button.btn.primary", { onclick: newPage }, "New page"), h("button.btn", { title: `Reads what is in ${data.vault}/inbox and writes linked pages from it`, onclick: ingest }, "Ingest the inbox"), h("button.btn", { onclick: check }, "Check links"),
      h("button.btn", { onclick: () => openFile(`${data.vault}/wiki/overview.md`) }, "Edit the overview")),
    h("div.tiles", { style: { marginTop: "14px", maxWidth: "720px" } }, ...KINDS.slice(1).map(([k, l]) => h("div.tile", h("div.k", l), h("div.v", data.pages.filter(p => p.type === k).length)))))
  drawList()
  if (picked && data.pages.some(p => p.name === picked)) show(picked)
}
