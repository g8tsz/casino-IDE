// Free checks on a chat message as you type it: no model call. Shared by the page and the server tests.
export const MIN_LENGTH = 15
export const BYPASS = "*"                 // a message starting with * is sent exactly as typed
export const estimate = t => Math.ceil(String(t || "").length / 4)

const VAGUE = /\b(fix (it|this|that)|make it (better|work|nicer)|clean (it )?up|improve (it|this)|the thing|stuff|something like|etc\.?)(?=\W|$)/i
const POLITE = /^(hi|hey|hello)\b|\b(please|could you|can you|would you|thank you|thanks)\b/i
const FILEISH = /@\S+|[\w-]+\/[\w./-]+|\b[\w-]+\.(js|mjs|ts|json|py|html|css|md|csv|zst)\b/i
const DONE = /\b(done when|so that|until|must|should (pass|be|show)|target|expect|rtp|max win)\b|\d+(\.\d+)?\s?(%|x\b|mb\b|ms\b)/i

export function hints(text) {
  const t = String(text || "").trim()
  if (t.length < MIN_LENGTH || t.startsWith(BYPASS) || t.startsWith("/")) return []
  const out = []
  if (VAGUE.test(t)) out.push("Say what is wrong and what it should do instead of \"fix it\" or \"make it better\".")
  if (t.length > 60 && !FILEISH.test(t) && /\b(change|edit|fix|update|add|remove|rename|refactor|bug|error)\b/i.test(t)) out.push("Name the file, or attach it with @, so the AI does not search for it.")
  if (t.length > 80 && !DONE.test(t) && /\b(fix|build|make|implement|balance|tune|optimi[sz]e)\b/i.test(t)) out.push("Say how to tell it is done (a number, a check that passes, what you should see).")
  if (t.length > 1200) out.push("Long message: put the one-line goal first.")
  if (POLITE.test(t) && t.length < 400) out.push("Courtesy words cost tokens and change nothing; they can go.")
  return out.slice(0, 3)
}
