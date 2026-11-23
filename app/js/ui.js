// Small DOM helpers shared by every view.
export function h(spec, ...rest) {
  const [tag, ...classes] = spec.split(".")
  const el = document.createElement(tag || "div")
  if (classes.length) el.className = classes.join(" ")
  for (const r of rest.flat(Infinity)) {
    if (r == null || r === false) continue
    if (r instanceof Node) el.append(r)
    else if (typeof r === "object") {
      for (const [k, v] of Object.entries(r)) {
        if (k.startsWith("on")) el.addEventListener(k.slice(2), v)
        else if (k === "style" && typeof v === "object") Object.assign(el.style, v)
        else if (k in el && k !== "list") { try { el[k] = v } catch { el.setAttribute(k, v) } }
        else if (v !== false && v != null) el.setAttribute(k, v)
      }
    } else el.append(String(r))
  }
  return el
}
export const clear = el => { el.replaceChildren(); return el }
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))

let toastTimer
export function toast(text, ms = 3200) {
  const t = document.getElementById("toast")
  t.textContent = text; t.hidden = false
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true }, ms)
}
export function modal(content) {
  const m = document.getElementById("modal")
  clear(m).append(h("div.dialog", content)); m.hidden = false
  m.onclick = e => { if (e.target === m) closeModal() }
}
export function closeModal() { document.getElementById("modal").hidden = true }
// Escape closes the open dialog, like every desktop app.
document.addEventListener("keydown", e => { if (e.key === "Escape" && !document.getElementById("modal").hidden) { e.stopPropagation(); closeModal() } }, true)

export const money = v => v == null ? "?" : "$" + (v < 0.01 && v > 0 ? v.toFixed(4) : v.toFixed(2))
export const num = v => Number(v || 0).toLocaleString("en-US")
export const kTok = v => v >= 1e6 ? (v / 1e6).toFixed(2) + "M" : v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(v || 0)
export const pct = (v, d = 1) => (v * 100).toFixed(d) + "%"
export const oneIn = p => p > 0 ? "1 in " + (1 / p >= 1e6 ? (1 / p / 1e6).toFixed(1) + "M" : 1 / p >= 10000 ? Math.round(1 / p / 1000) + "k" : 1 / p >= 100 ? num(Math.round(1 / p)) : (1 / p).toFixed(1)) : "never"
export const mb = bytes => (bytes / 1024 / 1024).toFixed(1) + " MB"
export const ago = t => {
  const s = (Date.now() - new Date(t).getTime()) / 1000
  return s < 90 ? "just now" : s < 3600 ? Math.round(s / 60) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : new Date(t).toLocaleDateString()
}

// Markdown to safe HTML: everything is escaped first, then a small set of marks is turned into tags.
export function md(src) {
  const blocks = []
  let text = esc(src).replace(/```([\w-]*)\n([\s\S]*?)(```|$)/g, (_, lang, code) => { blocks.push(`<pre><code>${code.replace(/\n$/, "")}</code></pre>`); return `\u0000${blocks.length - 1}\u0000` })
  const inline = s => s.replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<i>$2</i>")
  const out = []
  let list = null, table = null
  const flush = () => { if (list) { out.push(`<${list.t}>${list.items.join("")}</${list.t}>`); list = null } if (table) { out.push("<table>" + table.join("") + "</table>"); table = null } }
  for (const line of text.split("\n")) {
    let m
    if ((m = /^\u0000(\d+)\u0000$/.exec(line.trim()))) { flush(); out.push(blocks[m[1]]); continue }
    if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) { flush(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); continue }
    if ((m = /^\s*([-*]|\d+\.)\s+(.*)$/.exec(line))) {
      const t = /\d/.test(m[1]) ? "ol" : "ul"
      if (table) flush()
      if (!list || list.t !== t) { flush(); list = { t, items: [] } }
      list.items.push(`<li>${inline(m[2])}</li>`); continue
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      if (list) flush()
      if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue
      const cells = line.trim().slice(1, -1).split("|").map(c => inline(c.trim()))
      table ||= []
      table.push("<tr>" + cells.map(c => table.length ? `<td>${c}</td>` : `<th>${c}</th>`).join("") + "</tr>"); continue
    }
    flush()
    if (line.trim()) out.push(`<p>${inline(line)}</p>`)
  }
  flush()
  return out.join("").replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[i])
}
