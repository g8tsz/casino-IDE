// Talks to the local backend. The desktop app passes a session token in the page URL.
const token = new URLSearchParams(location.search).get("t") || ""
const headers = () => ({ "content-type": "application/json", ...(token ? { "x-studio-token": token } : {}) })

export async function get(path, params) {
  const qs = params ? "?" + new URLSearchParams(params) : ""
  const r = await fetch("/api" + path + qs, { headers: headers() })
  const data = await r.json()
  if (!r.ok) throw new Error(data.error || "Request failed")
  return data
}
export async function post(path, body) {
  const r = await fetch("/api" + path, { method: "POST", headers: headers(), body: JSON.stringify(body || {}) })
  const data = await r.json()
  if (!r.ok) throw new Error(data.error || "Request failed")
  return data
}
// Read a server-sent stream (works for POST too). onEvent gets each JSON event.
async function readStream(r, onEvent) {
  const reader = r.body.getReader(), dec = new TextDecoder()
  let buf = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2)
      if (line.startsWith("data: ")) { try { onEvent(JSON.parse(line.slice(6))) } catch (e) { console.error(e) } }
    }
  }
}
export async function stream(path, body, onEvent) {
  const r = await fetch("/api" + path, { method: "POST", headers: headers(), body: JSON.stringify(body || {}) })
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || "Request failed") }
  await readStream(r, onEvent)
}
export async function follow(jobId, onEvent, signal) {
  const r = await fetch("/api/run/stream?id=" + encodeURIComponent(jobId), { headers: headers(), signal })
  await readStream(r, onEvent)
}
export const rawUrl = path => "/api/fs/raw?path=" + encodeURIComponent(path) + (token ? "&t=" + token : "")
