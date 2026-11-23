# Art style guide template (one page per game)

The agreed art direction for one game, written by the design gate ([design-gate.md](design-gate.md)) and measured by every review after it. Two files, kept in step:

- `<game>/design/STYLE_GUIDE.md`: the page below, for artists, image-model briefs and reviewers
- `<game>/design/style_guide.json`: the same numbers for `visual_checks.py --style-guide` (schema below)

A guide is `proposed` until the team signs it off, then `agreed`. Values the design doc didn't give are marked **PROPOSED** until then. Defaults below come from the benchmarks (Trash King, Need Fuel); change them per game, but keep one rule for everything.

---

## STYLE_GUIDE.md

```markdown
# <Game> art style guide

_Status: proposed | agreed (<date>, by <who>) · Measured at: 256 px symbol canvas · JSON: style_guide.json_

## One-line direction
<e.g. "Flat cel-shaded cartoon, thick dark-plum outline, one hard highlight upper left; dusk scene kept quiet behind a dark board.">

## Outline
- Thickness: **<6> px at a 256 px canvas** (± <2> px), the same on symbols, character, logo, plates and UI icons. Scale it with the asset: 3 px at 128 px.
- Colour: **<#1b1024>** (one dark colour, never pure black unless chosen; never a coloured glow standing in for a line).
- Inner lines: thinner (about half), same colour.

## Shading
- <Cel, 2 steps>: base colour + one shadow step (darker, slightly shifted hue toward <purple>), no airbrushed gradients.
- Highlight: <one hard-edged highlight> per form, at most <3%> of the asset's area. No plastic gloss on everything.
- Ambient occlusion / texture: <none | light grain on backgrounds only>.

## Light
- Direction: **<upper left>** for every asset. Shadows fall lower right. Rim light colour: <#…> (if any).

## Palette (hex)
| Use | Colours |
|---|---|
| Background | <#2a1f3d #3b2c52 #1d1630> |
| Board / cells / frame | <#120c1c #2d5a3a> |
| Low pays | <one per symbol: #3a7bd5 (J) #3fae5a (Q) #8a4fd1 (K) #e07b2a (A)> |
| High pays | <#…> |
| Specials | <reserved: #ffcf3a (wild) #ff3d6e (scatter)> |
| UI (bet bar, menus, modals) | <#1d1630 #f4ecff #3fae5a> |
| FX | <#ffd970 #fff4c9> |

## Saturation budget
- Background mean saturation ≤ **<0.35>**; board ≤ **<0.30>**.
- Symbols median at least **<0.15>** above the background.
- Order: low pays < high pays ≤ specials. The most saturated, brightest pixels belong to specials and wins.

## Symbol families
| Family | Rule | Assets |
|---|---|---|
| Low pays | <Same base shape (bottle cap) with a letter, one flat colour each, no gloss> | <assets/symbols/l*.webp> |
| High pays | <Detailed theme objects, 2–3 colours each, ranked by size and richness; no two share a hue family> | <assets/symbols/h*.webp> |
| Specials | <Own silhouette (sack / orb), reserved colours, idle animation> | <assets/symbols/wild.webp, scatter.webp> |

## Fonts
- Display (titles, plates, amounts, buttons): **<Font>** (<licence>), <outline / fill rule>
- UI (bet bar, menus): **<Font>**
- Rules body text: <Font or system-ui> (small text only)

## FX
- Authored only: sprite sheets / Spine / hand-painted ray art in this palette and outline rule.
- Rays and particles always behind titles and amounts.
- Banned: CSS or canvas sunbursts, conic-gradient rays, generic particle bursts, glowing CSS borders as frames.
- Idle motion only on: <high pays, specials, character>. Background ambience slow and low contrast.

## Do / don't
- Do: <…>
- Don't: <…>
```

---

## style_guide.json

Paths in `assets` are globs relative to the frontend folder (`fnmatch`: `*` also crosses `/`). Families without `assets` fall back to the review's own detection (symbols from the game's JSON, then path keywords: background, ui, logo, plates, character). Every key except `game` and `palette` is optional; checks without a value are skipped.

```json
{
  "schema": "review-game/style-guide@1",
  "game": "<game-folder>",
  "status": "proposed",
  "proposed": ["outline.px", "saturation.min_gap"],
  "measure_at_px": 256,
  "outline": {
    "px": 6,
    "tolerance_px": 2,
    "colour": "#1b1024",
    "max_delta_e": 20,
    "families": ["low", "high", "special", "character", "logo", "plates", "ui"]
  },
  "shading": {
    "style": "cel",
    "steps": 2,
    "highlight": "one hard highlight, upper left",
    "max_specular": 0.03,
    "min_flat_fill": null
  },
  "light": "upper-left",
  "palette": {
    "background": ["#2a1f3d", "#3b2c52", "#1d1630"],
    "board": ["#120c1c", "#2d5a3a"],
    "low": ["#3a7bd5", "#3fae5a", "#8a4fd1", "#e07b2a"],
    "high": ["#c8323c", "#f2c14e", "#6b8f3a"],
    "special": ["#ffcf3a", "#ff3d6e"],
    "ui": ["#1d1630", "#f4ecff", "#3fae5a"],
    "fx": ["#ffd970", "#fff4c9"],
    "shared": ["#1b1024", "#ffffff"]
  },
  "palette_tolerance": 22,
  "max_off_palette": 0.25,
  "saturation": {
    "background_max": 0.35,
    "board_max": 0.30,
    "min_gap": 0.15,
    "order": ["low", "high", "special"]
  },
  "families": {
    "low":        {"assets": ["assets/symbols/l*.*"], "max_hues": 1, "saturation_max": 0.65, "rule": "bottle caps with a letter, one flat colour each"},
    "high":       {"assets": ["assets/symbols/h*.*"], "max_hues": 3, "rule": "detailed theme objects"},
    "special":    {"assets": ["assets/symbols/wild.*", "assets/symbols/scatter.*"], "rule": "own silhouette, reserved colours"},
    "background": {"assets": ["assets/bg/*.*"]},
    "board":      {"assets": ["assets/frame*.*"]},
    "ui":         {},
    "logo":       {},
    "plates":     {},
    "character":  {}
  },
  "fonts": {
    "display": ["Pirata One"],
    "ui": ["Grenze"],
    "body": ["system-ui"]
  },
  "fx": {
    "rules": ["authored sprite sheets only", "rays behind text"],
    "banned_css": ["conic-gradient", "repeating-conic-gradient"]
  }
}
```

### What `visual_checks.py --style-guide` measures

Each asset is scaled so its longest side is `measure_at_px`, then:

| Check | Measured | Violation when |
|---|---|---|
| Outline thickness | consecutive dark rings inward from the cut-out edge, in px | outside `px ± tolerance_px` for a family in `outline.families`; 0 px = "no outline" |
| Outline colour / darkness | mean colour of that band vs `outline.colour` | ΔE > `max_delta_e`, or the band is lighter than the guide colour |
| Saturation | mean HSV saturation of opaque pixels | above the family's `saturation_max` / below `saturation_min`; background above `background_max`; board above `board_max` |
| Background vs symbols | median background saturation vs median symbol saturation | gap < `min_gap` |
| Tier order | median saturation per family in `saturation.order` | a lower tier is louder than the next (0.03 slack) |
| Palette distance | share of pixels whose nearest colour in the family palette (+ `shared`, + outline colour) is more than `palette_tolerance` ΔE away | share > `max_off_palette`; the worst off-palette colours are listed as hex |
| Hue count | saturated hue families (30° bins) with ≥ 12% of the saturated pixels | more than the family's `max_hues` |
| Specular gloss | near-white, low-saturation pixels | share > `shading.max_specular` |
| Flat fill | interior share in flat colour | below `shading.min_flat_fill` (when set) |
| Fonts | first font in every CSS `font-family` stack and canvas `ctx.font` | not in `fonts` (generic fallbacks ignored) |
| FX | `fx.banned_css` patterns in CSS/JS/HTML | any hit (PT-12 lead) |

Numbers are leads: confirm each violation on `style_lineup.png` or the asset itself before it goes in a report. Art that is opaque (backgrounds), dark all over (outline can't be told apart) or an atlas is reported as "not measurable" for the checks that need a cut-out edge.
