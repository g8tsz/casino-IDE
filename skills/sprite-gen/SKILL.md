---
name: sprite-gen
description: >-
  Generate images and game sprites through GPT or Grok with guided provider 
  choices. Handles sprite sheets, image generation/editing, animate-still-to-video, 
  video extension/editing, chroma removal, atlases, curation, palette swap, 
  scene composition, and motion inspection. Use `/sprite-gen` for workflow guidance.
disable-model-invocation: true
---

# Sprite Gen

Generate clean sprites, loops, atlases, and game assets with AI-backed image and video tools. Choose your generation provider (Codex, Grok, OpenAI) and let the pipeline handle extraction, alignment, cleanup, and export.

## Quick Start

**Generation entry points:**

```bash
# Generate sprites from a text description
/sprite-gen make sprites

# Generate a single image or edit an existing one
/sprite-gen make image

# Animate a still image into a video clip
/sprite-gen animate still

# Continue or edit an existing video clip
/sprite-gen extend video
/sprite-gen edit video
```

**Asset tools (no generation needed):**

```bash
# Remove background, recolor, compose layers, inspect motion
/sprite-gen cutout              # Remove uniform background
/sprite-gen recolor             # Palette swap or recolor
/sprite-gen compose             # Rig layer composition
/sprite-gen motion              # Inspect stride and foot contact
/sprite-gen shadow              # Project shadow on existing asset
/sprite-gen background          # Create repeating tile or background
```

## What This Skill Does

| Task | Generates | Delivers |
|------|-----------|----------|
| **Sprites** | Sprite sheets from AI descriptions | PNG atlas + extracted frames + metadata |
| **Image** | Single images or edits | Verified image file + generation report |
| **Video** | Animate a still, extend a clip, reference-to-video | MP4 + frame metadata + facing detection |
| **Cutout** | Extracts from existing image | Transparent PNG, chroma-removed |
| **Recolor** | Palette swap on existing sprite | Recolored atlas or frames |
| **Compose** | Layers + rigging | Animated composition |
| **Motion** | Analyzes existing animation | Stride measurement, foot contact, pose duplication |
| **Shadow** | Projects shadow on asset | Shadow-composited PNG/video |

## Generation Providers

You choose the provider based on what's available:

| Provider | Speed | Cost | Login | Best For |
|----------|-------|------|-------|----------|
| **Codex** | Fast | Free (local) | No | Sprites, quick iteration |
| **Grok** | Medium | Subscription | Yes | Video, complex scenes |
| **OpenAI** | Medium | Pay-per-call | API key | Server/container deployments |

**Workflow guidance** runs first and asks which provider you prefer. Your choice is saved and reused by default.

## Workflow: Before You Generate

When you run `/sprite-gen make sprites`, the skill:

1. **Checks access** to generation providers (local setup, API keys, logins)
2. **Asks for missing details**
   - What do you want generated? (description)
   - Which provider? (Codex, Grok, OpenAI)
   - Any existing images to base it on? (optional reference)
   - Facing direction? (for characters: left/right/preserve)
3. **Saves your defaults** for next time (optional)
4. **Runs generation** with your explicit provider choice
5. **Extracts and cleans up** automatically (background removal, frame extraction, alignment)

**No need to pick each step** — the pipeline is automatic. You choose provider and high-level direction; everything else follows.

## Side-View Direction (Characters)

When generating side-view characters, the skill inspects which direction they're facing:

```bash
/sprite-gen make sprites --facing right
/sprite-gen animate still --facing left --facing-fix mirror
/sprite-gen video --direction side --facing right
```

| Option | Behavior |
|--------|----------|
| `--facing preserve` (default) | Use whatever direction the AI generates |
| `--facing right`, `--facing left` | Request a specific direction in the prompt |
| `--facing-fix none` (default) | Record the direction; don't correct it |
| `--facing-fix mirror` | If detected direction is opposite, flip it in a copy |
| `--facing-fix regen` | If opposite, regenerate once and recheck |

**Note:** Direction detection is best-effort. Always review the output before choosing mirror or regen.

## Asset Tools (No Generation)

Use these on existing images/videos without generating new content:

### Cutout — Remove Background

```bash
/sprite-gen cutout input.png --output transparent.png
```

Removes uniform or similar-color backgrounds, produces transparent PNG.

### Recolor — Palette Swap

```bash
/sprite-gen recolor sprite.png --palette new-colors.json
/sprite-gen recolor-palette sprite.png --shift hue 30 --shift sat +20
```

Recolor existing sprites using a palette file or shift (hue, saturation, brightness).

### Compose — Layer Rigging

```bash
/sprite-gen compose-layers body.png legs.png arms.png --output character.png
```

Compose multiple layers with rigging metadata (anchor points, bone connections).

### Motion Inspection — Stride & Contact

```bash
/sprite-gen inspect-motion walking-cycle.png --foot-contact left-heel 12,45 right-heel 34,46
```

Measure stride length, foot contact points, and duplicate poses from a walking/running animation.

### Shadow — Projected

```bash
/sprite-gen shadow character.png --angle 45 --height 0.1 --output with-shadow.png
```

Project a shadow on an existing asset based on light angle and height.

### Background Tile — Repeat Pattern

```bash
/sprite-gen background-tile input.png --tile-width 64 --tile-height 64 --output repeating.png
```

Create a seamless repeating background from a source image.

## Video Routes

### Animate a Still

```bash
/sprite-gen animate still image.png --motion "jumping, landing"
```

Turns a static image into an animated video clip (i2v). Specify motion direction and the AI generates frames.

### Extend or Edit a Clip

```bash
/sprite-gen extend video.mp4 --continue "walking away"
/sprite-gen edit video.mp4 --replace "idle pose" --with "sitting pose"
```

Extend an existing clip or edit a section by replacing frames or motion.

### Video Batch (Grok Video Sprites)

```bash
/sprite-gen video-set input-video.mp4 --output sprite-atlas.png
```

Extract and compile a full sprite atlas from an existing video (loop detection, frame extraction, alignment).

## Output & Cleanup

All generation produces:

- **Verified media files** (PNG, MP4, WebP)
- **Generation report** (provider, model, facing detection, any corrections applied)
- **Metadata** (frame count, duration, anchors, contact points if applicable)
- **Automatic cleanup** (temporary files removed, output organized)

Curation view lets you review candidates and pick the final result before export.

## Curation View

After generation:

```bash
/sprite-gen curation view-atlas.png
```

Browse generated candidates, compare variations, and save the ones you want. Supports:
- Zoomed comparison
- Frame-by-frame playback (for videos)
- Facing direction confirmation
- Palette preview

## Engine Exports

Export for game engines:

```bash
/sprite-gen export-aseprite sprite.png
/sprite-gen export-pngs sprite.png --output frames/
```

- **Aseprite format** for animator-friendly editing
- **Individual PNGs** for engine asset pipelines (with frame metadata)

## Saved Defaults

Your provider choice, favorite generation settings, and export format are saved:

```bash
/sprite-gen defaults show
/sprite-gen defaults save --provider grok --facing right
/sprite-gen defaults clear
```

Saved settings are reused on next generation request unless you override them.

## Runtime Requirements

- **Codex** — Included in this installation (local, free)
- **Grok** — Requires API key (free tier or subscription)
- **OpenAI** — Requires `OPENAI_API_KEY` environment variable (billed per call)
- **Video tools** — `ffmpeg` for video extraction and assembly; `img2webp` for animated WebP output

If a tool is missing, the skill reports which routes are unavailable and offers alternatives.

## Complete Guide

Detailed workflows and advanced options live in the documentation:

- **atlas-workflow** — Full sprite sheet generation and extraction
- **video** — Animate, extend, edit, and reference-to-video routes
- **video-pipeline** — Batch video-to-sprite and loop detection
- **gen** — Single image generation and editing
- **curation** — Browsing and selecting generated candidates
- **sheet-slicing** — Import and slice existing sprite sheets
- **recolor** — Palette mapping and color shifts
- **layer-tracks** — Rigging and bone composition
- **asset-tools** — Background removal, shadows, motion inspection
- **scene** — Optional 3D placement, lighting, and camera
- **engine-export** — Aseprite and per-frame PNG export

## Tips

✅ **Do:**
- Use workflow guidance to set your provider first
- Review generated candidates in curation view before exporting
- Save defaults to speed up repeat tasks
- Check facing direction for side-view characters
- Use `--facing-fix mirror` or `--regen` to correct direction mismatches

❌ **Don't:**
- Try to use OpenAI without setting `OPENAI_API_KEY` (it's not a default fallback)
- Skip the curation step — you pick the final result
- Infer walking direction from bottom silhouette alone (use `inspect-motion` for accurate stride)
- Change source assets to force a scene composition to work

## Common Workflows

### Generate a full sprite sheet

```
1. /sprite-gen make sprites
   → Workflow: Pick Codex, describe the character
2. Review generated candidates in curation
3. Export as PNG atlas + individual frames
```

### Animate a still image

```
1. /sprite-gen animate still character.png
   → Workflow: Describe the motion (jump, run, idle)
2. Review video in curation
3. Export as MP4 or extract frames
```

### Recolor a sprite and export

```
1. /sprite-gen recolor sprite.png --palette colors.json
2. /sprite-gen export-pngs recolored.png --output frames/
```

### Inspect motion and measure stride

```
1. /sprite-gen inspect-motion walking.png --foot-contact left 12,45 right 34,46
   → Reports stride length, pose duplication, contact points
```

---

**One-liner:** `/sprite-gen make sprites` → Workflow picks provider → AI generates → Pipeline extracts and cleans → You pick the best in curation → Export ready.
