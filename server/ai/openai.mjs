// ChatGPT turn: streaming tool loop on OpenAI chat completions. OpenAI caches long prompt prefixes by itself,
// so the stable system prompt and tool list stay first and unchanged here too.
import OpenAI from "openai"
import { TOOLS, validate } from "./tools.mjs"
import * as settings from "../settings.mjs"

export function available() { return !!settings.getKey("openai") }
const client = () => new OpenAI({ apiKey: settings.getKey("openai") })
const toolDefs = allowWrite => TOOLS.filter(t => allowWrite || !t.write).map(t => ({
  type: "function", function: { name: t.name, description: t.description, parameters: t.schema },
}))

// history: OpenAI-format messages (without the system message, which is added on each request).
export async function turn({ model, system, history, allowWrite, useTools = true, signal, emit, runTool, onUsage }) {
  const c = client()
  const tools = useTools ? toolDefs(allowWrite) : undefined
  let finalText = ""
  for (let step = 0; step < 60; step++) {
    let stream
    try {
      stream = await c.chat.completions.create({
        model, stream: true, stream_options: { include_usage: true },
        messages: [{ role: "system", content: system }, ...history],
        ...(tools ? { tools } : {}),
      }, { signal })
    } catch (err) { throw friendly(err) }
    let text = "", finish = null
    const calls = []
    try {
      for await (const chunk of stream) {
        if (chunk.usage) {
          const cached = chunk.usage.prompt_tokens_details?.cached_tokens || 0
          onUsage({ in: (chunk.usage.prompt_tokens || 0) - cached, out: chunk.usage.completion_tokens || 0, cacheRead: cached, cacheWrite: 0 }, chunk.model || model)
        }
        const choice = chunk.choices?.[0]
        if (!choice) continue
        if (choice.delta?.content) { text += choice.delta.content; emit({ type: "text", text: choice.delta.content }) }
        for (const tc of choice.delta?.tool_calls || []) {
          const slot = calls[tc.index] ||= { id: "", name: "", args: "" }
          if (tc.id) slot.id = tc.id
          if (tc.function?.name) slot.name += tc.function.name
          if (tc.function?.arguments) slot.args += tc.function.arguments
        }
        if (choice.finish_reason) finish = choice.finish_reason
      }
    } catch (err) { throw friendly(err) }
    finalText += text
    const real = calls.filter(Boolean)
    if (!real.length) {
      history.push({ role: "assistant", content: text })
      if (finish === "length") emit({ type: "note", text: "The reply hit the length limit." })
      if (finish === "content_filter") emit({ type: "note", text: "The model declined this request." })
      break
    }
    if (finish === "length") throw new Error("The reply was cut off inside a tool call (length limit). Ask for a smaller step.")
    history.push({ role: "assistant", content: text || null, tool_calls: real.map(k => ({ id: k.id, type: "function", function: { name: k.name, arguments: k.args } })) })
    const pictures = []
    for (const k of real) {
      const tool = TOOLS.find(t => t.name === k.name)
      let input = null, problem = null
      try { input = JSON.parse(k.args || "{}") } catch { problem = "arguments are not valid JSON" }
      problem ||= !tool ? "unknown tool" : (tool.write && !allowWrite) ? "writes are off in Ask mode" : validate(tool, input)
      if (problem) { history.push({ role: "tool", tool_call_id: k.id, content: "Error: " + problem }); continue }
      const r = await runTool(k.name, input)
      history.push({ role: "tool", tool_call_id: k.id, content: (r.error ? "Error: " : "") + r.text })
      if (r.images?.length) pictures.push(...r.images)
    }
    // Tool messages carry text only here, so pictures (video frames) follow in a user message, in order.
    if (pictures.length) history.push({ role: "user", content: [{ type: "text", text: "Frames from the video, in order: " + pictures.map(p => p.label).join(", ") }, ...pictures.map(p => ({ type: "image_url", image_url: { url: `data:${p.media_type};base64,${p.data}`, detail: "low" } }))] })
  }
  return finalText
}

function friendly(err) {
  if (err instanceof OpenAI.AuthenticationError) return new Error("OpenAI rejected the API key. Check it in Settings.")
  if (err instanceof OpenAI.NotFoundError) return new Error("OpenAI does not know that model id (or the key has no access): " + err.message)
  if (err instanceof OpenAI.RateLimitError) return new Error("OpenAI rate limit or quota reached: " + err.message)
  if (err instanceof OpenAI.APIError) return new Error(`OpenAI API error ${err.status ?? ""}: ${err.message}`)
  return err
}

export async function listModels() {
  const out = []
  for await (const m of client().models.list()) if (/^(gpt|o\d|chatgpt)/.test(m.id)) out.push({ id: m.id, label: m.id })
  return out.sort((a, b) => a.id.localeCompare(b.id))
}
