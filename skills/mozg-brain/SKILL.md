---
name: mozg-brain
description: Search mozg knowledge bases for game docs, math engine refs, RGS specs, and Stake Engine guides. Auto-picks the best brain for your question instead of guessing. Use `/mozg-brain <question>` or `/brain <question>`.
disable-model-invocation: true
---

# mozg-brain — Smart Knowledge Base Search

Use this skill to search mozg "brains" (indexed knowledge bases) for answers on Stake Engine, math SDKs, RGS specs, game mechanics, and other project docs. The skill auto-selects the best brain so you don't have to guess which one covers your question.

## Quick Start

Run `/mozg-brain` followed by your question:

```
/mozg-brain What's the RTP approval range for Stake games?
/mozg-brain How do I configure autoplay in the math SDK?
/mozg-brain What symbols are reserved in slot games?
/brain How do I export books to the frontend?
```

## How It Works

1. **You ask** — describe what you need to know
2. **Skill lists** all available brains (indexed docs like Stake Engine guides, RGS API specs, math SDK references)
3. **Skill picks** the most relevant brain based on your question's topic
4. **Skill searches** that brain and returns the answer with a source citation
5. **You get** the answer + link to the original brain for deeper reading

## Supported Knowledge Bases

The available brains include (exact list varies by setup):

- **mozg/stake-engine** — Stake Engine math SDK, RGS API contracts, game approval rules
- **mozg/stake-web-sdk** — Web SDK, Pixi, Svelte, frontend patterns
- **mozg/game-docs** — Per-game setup, math flows, asset pipelines
- **mozg/rgs-spec** — RGS protocol, authentication, round contracts
- Other project-specific brains as they're added

## Example Queries

### Math & Approval
```
/mozg-brain What's the maximum RTP spread allowed across modes?
/mozg-brain How do I validate an RTP before generating books?
/mozg-brain What's the difference between betmode and variance?
```

### Frontend & Web
```
/mozg-brain How do I load math outcomes in the frontend?
/mozg-brain What's the Pixi sprite sheet format?
/mozg-brain How do I implement autoplay with bet persistence?
```

### Game Setup
```
/mozg-brain Where are the publish files for cult-tumble?
/mozg-brain How do I sync math changes to the frontend?
/mozg-brain What's the structure of a game-meta.json file?
```

### RGS & Backend
```
/mozg-brain What does the RGS authenticate endpoint return?
/mozg-brain How do I verify a round signature?
/mozg-brain What's the format of a play request?
```

## What You'll Get

Each answer includes:

- **Direct answer** to your question
- **Source citation** showing which brain answered it (e.g., "via mozg/stake-engine, exam: 82%")
- **Context links** to dig deeper if needed

## Workflow

```
Skill Steps:
- [ ] Step 1: Load mozg tools via ToolSearch if not already loaded
- [ ] Step 2: List all available brains
- [ ] Step 3: Pick the best brain for your question
- [ ] Step 4: Search the chosen brain
- [ ] Step 5: Return answer with source citation
```

## Tips

- **Be specific** — "RTP for bonus mode" beats "RTP question"
- **Use domain terms** — "betmode", "GameState", "books" help the brain narrow focus
- **Multi-part questions** — If you ask 3 things at once, the brain may only catch one; split into separate `/mozg-brain` calls
- **Exam scores** — Higher score (0-100%) means the brain is more reliable for its topic; use as a tiebreaker if two brains are equally relevant

## Limits

- This is a **read-only** connection (no writing to brains)
- **Rate-limited** per caller
- If you hit a rate limit, wait a moment and try again
- If a brain isn't indexed yet, you'll see an empty result — that's normal, just ask your question in chat instead

## Offline Fallback

If mozg isn't available (MCP not registered, network issue, etc.), fall back to:
1. Check `stake-engine-skills/references/` in this repo for quick answers
2. Read AGENTS.md and the per-game SKILL.md files
3. Ask in chat — I can search the repo directly

---

**Pro tip:** Save frequently-used searches. If you find a brain question you ask a lot, we can set up a more specific skill or alias.
