// Claude turn: streaming manual tool loop on the Messages API (we host the loop: tools run on this PC with approvals).
// Prompt caching on every request: stable system prompt + tool list first, a cache breakpoint on the system block,
// and top-level cache_control so the growing conversation is cached too.
import Anthropic from "@anthropic-ai/sdk"
import { TOOLS, validate } from "./tools.mjs"
import * as settings from "../settings.mjs"

// Models that take the server-side refusal fallback (the API re-runs a declined request on a fallback model).
const FALLBACK_MODELS = new Set(["claude-fable-5-2", "claude-opus-5-5", "claude-sonnet-5-5"])

export function available() { return !!settings.getKey("claude") }

function client() {
  const apiKey = settings.getKey("claude")
  return apiKey ? new Anthropic({ apiKey }) : new Anthropic()
}
const toolDefs = allowWrite => TOOLS.filter(t => allowWrite || !t.write).map(t => ({
  name: t.name, description: t.description, input_schema: t.schema, eager_input_streaming: true,
}))

// history: Anthropic-format messages, append-only (thinking blocks go back unchanged).
export async function turn({ model, system, history, allowWrite, useTools = true, effort, signal, emit, runTool, onUsage }) {
  const c = client()
  const tools = useTools ? toolDefs(allowWrite) : undefined
  let jsonRetries = 0
  let finalText = ""
  for (let step = 0; step < 60; step++) {
    const params = {
      model, max_tokens: 64000,
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      cache_control: { type: "ephemeral" },
      thinking: { type: "adaptive", display: "summarized" },
      output_config: { effort: effort || "high" },
      messages: history,
      ...(tools ? { tools } : {}),
      ...(FALLBACK_MODELS.has(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
    }
    const stream = c.beta.messages.stream(params, { signal })
    stream.on("text", delta => emit({ type: "text", text: delta }))
    stream.on("thinking", delta => emit({ type: "thinking", text: delta }))
    let message
    try {
      message = await stream.finalMessage()
      jsonRetries = 0
    } catch (err) {
      // API errors are final; an unparseable tool input or a dropped connection is retried.
      if (err instanceof Anthropic.APIError || signal?.aborted || jsonRetries++ >= 2) throw friendly(err)
      emit({ type: "note", text: "Connection dropped mid-reply, asking again." })
      continue
    }
    const u = message.usage || {}
    onUsage({ in: u.input_tokens || 0, out: u.output_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0 }, message.model)
    for (const b of message.content) if (b.type === "text") finalText += b.text
    for (const b of message.content) if (b.type === "fallback") emit({ type: "note", text: `${b.from?.model} declined; ${b.to?.model} continued.` })

    if (message.stop_reason === "refusal") {
      history.push({ role: "assistant", content: message.content.length ? message.content : [{ type: "text", text: "(declined)" }] })
      emit({ type: "note", text: "The model declined this request" + (message.stop_details?.category ? ` (${message.stop_details.category})` : "") + "." })
      break
    }
    if (message.stop_reason === "pause_turn") { history.push({ role: "assistant", content: message.content }); continue }
    const calls = message.content.filter(b => b.type === "tool_use")
    if (!calls.length) {
      history.push({ role: "assistant", content: message.content })
      if (message.stop_reason === "max_tokens") emit({ type: "note", text: "The reply hit the length limit." })
      break
    }
    // A tool input cut off by max_tokens can still parse: never run it.
    if (message.stop_reason === "max_tokens") throw new Error("The reply was cut off inside a tool call (length limit). Ask for a smaller step.")
    history.push({ role: "assistant", content: message.content })
    const results = []
    for (const call of calls) {
      const tool = TOOLS.find(t => t.name === call.name)
      const problem = !tool ? "unknown tool" : (tool.write && !allowWrite) ? "writes are off in Ask mode" : validate(tool, call.input)
      if (problem) {
        results.push({ type: "tool_result", tool_use_id: call.id, is_error: true, content: problem === "writes are off in Ask mode" ? problem : JSON.stringify({ INVALID_INPUT: problem }) })
        continue
      }
      const r = await runTool(call.name, call.input)
      // Pictures a tool returned (video frames) go to the model as image blocks, each after its timestamp.
      const content = r.images?.length ? [{ type: "text", text: r.text }, ...r.images.flatMap(im => [{ type: "text", text: `Frame at ${im.label}:` }, { type: "image", source: { type: "base64", media_type: im.media_type, data: im.data } }])] : r.text
      results.push({ type: "tool_result", tool_use_id: call.id, content, ...(r.error ? { is_error: true } : {}) })
    }
    history.push({ role: "user", content: results })   // all results in one message
  }
  return finalText
}

function friendly(err) {
  if (err instanceof Anthropic.AuthenticationError) return new Error("Claude rejected the API key. Check it in Settings.")
  if (err instanceof Anthropic.PermissionDeniedError) return new Error("This Claude key has no access to that model: " + err.message)
  if (err instanceof Anthropic.NotFoundError) return new Error("Claude does not know that model id: " + err.message)
  if (err instanceof Anthropic.RateLimitError) return new Error("Claude rate limit reached. Wait a moment and send again.")
  if (err instanceof Anthropic.BadRequestError) return new Error("Claude refused the request: " + err.message)
  if (err instanceof Anthropic.APIError) return new Error(`Claude API error ${err.status ?? ""}: ${err.message}`)
  return err
}

export async function listModels() {
  const out = []
  for await (const m of client().models.list()) out.push({ id: m.id, label: m.display_name })
  return out
}
