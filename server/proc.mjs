// Runs commands on this PC and streams their output. Jobs are kept so a page reload can re-attach.
import { spawn } from "node:child_process"
import { EventEmitter } from "node:events"

const jobs = new Map()
let seq = 0

export function start({ command, cwd, title, env }) {
  const id = "job" + (++seq)
  const child = spawn(command, { cwd, shell: true, env: { ...process.env, FORCE_COLOR: "0", PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8", ...env }, windowsHide: true })
  const job = { id, command, cwd, title: title || command, started: Date.now(), ended: 0, code: null, log: "", events: new EventEmitter(), child }
  job.events.setMaxListeners(50)
  const push = chunk => {
    const text = chunk.toString("utf8")
    job.log += text
    if (job.log.length > 600_000) job.log = job.log.slice(-400_000)
    job.events.emit("data", text)
  }
  child.stdout.on("data", push)
  child.stderr.on("data", push)
  child.on("error", e => push("\n[failed to start: " + e.message + "]\n"))
  child.on("close", code => { job.code = code ?? -1; job.ended = Date.now(); job.events.emit("end", job.code) })
  jobs.set(id, job)
  return job
}
export const get = id => jobs.get(id)
export function listJobs() {
  return [...jobs.values()].map(j => ({ id: j.id, title: j.title, command: j.command, started: j.started, ended: j.ended, code: j.code }))
}
export function kill(id) {
  const job = jobs.get(id)
  if (!job || job.ended) return false
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(job.child.pid), "/T", "/F"], { windowsHide: true })
  else job.child.kill("SIGTERM")
  return true
}
export function killAll() { for (const j of jobs.values()) if (!j.ended) kill(j.id) }

// Run to completion and return the output (used by the AI run_command tool and checks).
export function run({ command, cwd, timeoutMs = 600_000, onData }) {
  return new Promise(resolve => {
    const job = start({ command, cwd })
    if (onData) job.events.on("data", onData)
    const timer = setTimeout(() => { kill(job.id) }, timeoutMs)
    job.events.on("end", code => { clearTimeout(timer); resolve({ code, output: job.log }) })
  })
}
