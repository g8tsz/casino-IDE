// Image generation with OpenAI's GPT image models (the ChatGPT image generator), saved straight into the game folder.
// One request per image, so each symbol gets its own file and its own line in the spend ledger.
import path from "node:path"
import fsp from "node:fs/promises"
import OpenAI, { toFile } from "openai"
import * as settings from "../settings.mjs"
import * as ledger from "../ledger.mjs"
import * as ws from "../workspace.mjs"

export const available = () => !!settings.getKey("openai")
const slug = s => String(s || "image").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "image"
const EXT = { png: "png", webp: "webp", jpeg: "jpg" }

function price(usage) {
  const p = settings.load().imagePrices
  if (!p || !usage) return null
  const d = usage.input_tokens_details || {}
  const text = d.text_tokens ?? usage.input_tokens ?? 0, img = d.image_tokens ?? 0
  return (text * (p.textIn || 0) + img * (p.imageIn || 0) + (usage.output_tokens || 0) * (p.imageOut || 0)) / 1e6
}

// { prompt, name, dir, size, transparent, quality, format, reference (workspace path of an image to match), game }
export async function generate(o) {
  if (!available()) throw new Error("No OpenAI API key yet. Add one in Settings to generate images.")
  if (!String(o.prompt || "").trim()) throw new Error("Write a prompt first.")
  const s = settings.load()
  const client = new OpenAI({ apiKey: settings.getKey("openai") })
  const format = o.transparent && o.format === "jpeg" ? "png" : (o.format || "png")
  const params = {
    model: s.imageModel, prompt: o.prompt, n: 1, size: o.size || "1024x1024",
    quality: o.quality || s.imageQuality || "medium", output_format: format,
    background: o.transparent ? "transparent" : "opaque",
  }
  let res
  try {
    if (o.reference) {
      const buf = await fsp.readFile(ws.resolve(o.reference))
      const ext = path.extname(o.reference).slice(1).toLowerCase()
      const type = ext === "webp" ? "image/webp" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png"
      res = await client.images.edit({ ...params, image: await toFile(buf, path.basename(o.reference), { type }) })
    } else res = await client.images.generate(params)
  } catch (err) {
    if (err instanceof OpenAI.AuthenticationError) throw new Error("OpenAI rejected the API key. Check it in Settings.")
    if (err instanceof OpenAI.NotFoundError) throw new Error(`OpenAI does not know the image model "${s.imageModel}" (or this key has no access). Change it in Settings.`)
    if (err instanceof OpenAI.RateLimitError) throw new Error("OpenAI rate limit or quota reached: " + err.message)
    if (err instanceof OpenAI.APIError) throw new Error(`OpenAI image error ${err.status ?? ""}: ${err.message}`)
    throw err
  }
  const b64 = res.data?.[0]?.b64_json
  if (!b64) throw new Error("OpenAI returned no image.")
  // Never overwrite: an existing name gets _2, _3, ...
  const dir = String(o.dir || "").replace(/^[\\/]+|[\\/]+$/g, ""), base = slug(o.name)
  let rel = `${dir}/${base}.${EXT[format]}`
  for (let i = 2; i < 500; i++) { try { await fsp.access(ws.resolve(rel)); rel = `${dir}/${base}_${i}.${EXT[format]}` } catch { break } }
  const out = await ws.writeBinary(rel, Buffer.from(b64, "base64"))
  const u = res.usage || {}
  const usd = price(res.usage)
  ledger.record({ provider: "openai", model: s.imageModel, kind: "image", game: o.game,
    usage: { in: u.input_tokens || 0, out: u.output_tokens || 0, cacheRead: 0, cacheWrite: 0 }, usd })
  return { path: out.path, bytes: out.size, usd, model: s.imageModel }
}

// Images already in a folder (newest first), for the gallery.
export async function gallery(dir) {
  let items; try { items = await ws.list(dir) } catch { return [] }
  const out = []
  for (const it of items) if (!it.dir && /\.(png|webp|jpe?g)$/i.test(it.name)) {
    const st = await fsp.stat(ws.resolve(it.path))
    out.push({ name: it.name, path: it.path, bytes: st.size, mtime: st.mtimeMs })
  }
  return out.sort((a, b) => b.mtime - a.mtime)
}
