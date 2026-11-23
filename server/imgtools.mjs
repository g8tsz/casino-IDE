// Game-ready art: shrink generated images to the size the game draws them at, save as WebP, and pack sprite sheets.
// Uses ffmpeg (already used for .ogg sounds). Originals are never changed.
import path from "node:path"
import fsp from "node:fs/promises"
import { spawn } from "node:child_process"
import * as ws from "./workspace.mjs"

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-y", "-loglevel", "error", ...args], { windowsHide: true })
    let err = ""
    child.stderr.on("data", d => { err += d })
    child.on("error", () => reject(new Error("ffmpeg was not found on this PC. Install it (winget install Gyan.FFmpeg) to resize and pack art.")))
    child.on("close", code => code === 0 ? resolve() : reject(new Error("ffmpeg: " + err.trim().slice(0, 300))))
  })
}
const stem = p => path.basename(p).replace(/\.[^.]+$/, "")
const cell = s => `scale=${s}:${s}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${s}:${s}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba`
const encode = (format, quality) => format === "png" ? ["-c:v", "png"] : ["-c:v", "libwebp", "-q:v", String(quality ?? 88), "-compression_level", "6"]

// { paths, dest, size, square, format, quality } -> one smaller file per image.
export async function resize(o) {
  const size = Math.max(16, Math.min(4096, Number(o.size) || 256)), format = o.format === "png" ? "png" : "webp"
  const dest = String(o.dest || "").replace(/^[\\/]+|[\\/]+$/g, "")
  await fsp.mkdir(ws.resolve(dest), { recursive: true })
  const out = []
  for (const p of o.paths || []) {
    const rel = `${dest}/${stem(p)}.${format}`
    // Symbols: fit inside a square with transparent padding. Backgrounds: longest side to `size`, shape kept.
    const vf = o.square ? cell(size) : `scale='if(gte(iw,ih),min(iw,${size}),-2)':'if(gte(iw,ih),-2,min(ih,${size}))':flags=lanczos`
    await ffmpeg(["-i", ws.resolve(p), "-vf", vf, "-frames:v", "1", ...encode(format, o.quality), ws.resolve(rel)])
    const [a, b] = await Promise.all([fsp.stat(ws.resolve(p)), fsp.stat(ws.resolve(rel))])
    out.push({ from: p, path: rel, before: a.size, bytes: b.size })
  }
  return out
}

// { paths, dest, name, size, cols, format, quality } -> <name>.webp/png + <name>.json (frame rectangles by image name).
export async function sheet(o) {
  const paths = o.paths || []
  if (paths.length < 2) throw new Error("Pick at least two images to pack a sheet.")
  if (paths.length > 64) throw new Error("A sheet holds 64 images at most.")
  const size = Math.max(16, Math.min(1024, Number(o.size) || 256)), format = o.format === "png" ? "png" : "webp"
  const cols = Math.max(1, Math.min(paths.length, Number(o.cols) || Math.ceil(Math.sqrt(paths.length))))
  const rows = Math.ceil(paths.length / cols), total = cols * rows
  const dest = String(o.dest || "").replace(/^[\\/]+|[\\/]+$/g, ""), name = String(o.name || "symbols").replace(/[^a-z0-9_-]/gi, "_")
  await fsp.mkdir(ws.resolve(dest), { recursive: true })
  const args = [], chains = [], layout = [], frames = {}
  paths.forEach(p => args.push("-i", ws.resolve(p)))
  // Empty cells at the end of the grid are filled with clear squares so the sheet is a full rectangle.
  for (let i = paths.length; i < total; i++) args.push("-f", "lavfi", "-i", `color=c=black@0.0:s=${size}x${size}:d=1,format=rgba`)
  for (let i = 0; i < total; i++) {
    chains.push(`[${i}:v]${i < paths.length ? cell(size) : "format=rgba"}[c${i}]`)
    const x = (i % cols) * size, y = Math.floor(i / cols) * size
    layout.push(`${x}_${y}`)
    if (i < paths.length) frames[stem(paths[i])] = { x, y, w: size, h: size }
  }
  const filter = chains.join(";") + ";" + Array.from({ length: total }, (_, i) => `[c${i}]`).join("") + `xstack=inputs=${total}:layout=${layout.join("|")}[out]`
  const rel = `${dest}/${name}.${format}`
  await ffmpeg([...args, "-filter_complex", filter, "-map", "[out]", "-frames:v", "1", ...encode(format, o.quality), ws.resolve(rel)])
  const atlas = `${dest}/${name}.json`
  await ws.write(atlas, JSON.stringify({ image: `${name}.${format}`, cell: size, cols, rows, frames }, null, 2))
  return { path: rel, atlas, bytes: (await fsp.stat(ws.resolve(rel))).size, cols, rows, count: paths.length }
}
