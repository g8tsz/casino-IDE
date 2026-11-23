#!/usr/bin/env python3
"""Turn a validated game design spec into an XGENIA build plan (Markdown).

For every feature the plan lists the mapped nodes grouped by XGENIA colour
(logic / data / visual / connection / custom code) with doc links, a suggested
wiring order, the telemetry events the feature must emit, and the constraint,
fairness and progression nodes that sit around the features. The output is
meant to be followed by a human on the Node Canvas, by the XGENIA AI chat panel,
or by Claude Code / Codex driving XGENIA over MCP.

Exit codes: 0 written, 2 could not read input or catalog.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any, Dict, List

COLOR_ORDER = ["logic", "data", "connection", "visual", "custom"]
COLOR_LABEL = {
    "logic": "Logic / slot feature nodes",
    "data": "Data, math and RNG nodes",
    "connection": "Connection nodes",
    "visual": "Visual nodes",
    "custom": "Custom code nodes",
}
# wiring order: trigger -> logic -> economy -> telemetry -> presentation
STAGE_OF = {
    "trigger": {"Feature Trigger", "Receive Event", "Input Action", "Button", "Reel Stop Watcher", "Value Changed"},
    "economy": {"Calculate Winnings", "Reel Ways Calculate Winnings", "Win Rollup", "Coin Collector",
                "Jackpot Tiers", "Check Jackpot", "Bet Mode", "Deposit Balance", "Withdraw Balance",
                "Get Balance by Player ID"},
    "telemetry": {"Telemetry Event", "Send Event", "RTP Monitor", "Hit Frequency Monitor", "Volatility Monitor"},
}


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--input", required=True, help="Path to game_design_spec.json (should already pass validation)")
    p.add_argument("--output", default=None, help="Write Markdown here (default: print to stdout)")
    p.add_argument("--catalog", default=None, help="Path to xgenia-nodes.json")
    return p.parse_args()


def load_catalog(path: str | None) -> Dict[str, Dict[str, str]]:
    here = Path(__file__).resolve().parent
    for cand in ([Path(path)] if path else []) + [here.parent / "references" / "xgenia-nodes.json", here / "xgenia-nodes.json"]:
        if cand.exists():
            data = json.loads(cand.read_text(encoding="utf-8"))
            out: Dict[str, Dict[str, str]] = {}
            for cat in data.get("categories", []):
                for node in cat.get("nodes", []):
                    out[node["name"]] = {"color": cat.get("color", "logic"), "category": cat["category"], "docs": node.get("docs", "")}
            return out
    raise FileNotFoundError("xgenia-nodes.json catalog not found; pass --catalog")


def stage(name: str, color: str) -> str:
    for st, names in STAGE_OF.items():
        if name in names:
            return st
    if color == "visual":
        return "presentation"
    return "logic"


def node_line(name: str, catalog: Dict[str, Dict[str, str]]) -> str:
    meta = catalog.get(name)
    if not meta:
        return f"- `{name}` (module node, no core docs)"
    return f"- `{name}` ({meta['category']}) - {meta['docs']}"


def group_by_color(names: List[str], catalog: Dict[str, Dict[str, str]]) -> Dict[str, List[str]]:
    groups: Dict[str, List[str]] = {c: [] for c in COLOR_ORDER}
    for n in names:
        color = catalog.get(n, {}).get("color", "logic")
        groups.setdefault(color, []).append(n)
    return groups


def wiring_order(names: List[str], catalog: Dict[str, Dict[str, str]]) -> List[str]:
    order = ["trigger", "logic", "economy", "telemetry", "presentation"]
    buckets: Dict[str, List[str]] = {o: [] for o in order}
    for n in names:
        buckets[stage(n, catalog.get(n, {}).get("color", "logic"))].append(n)
    return [f"{st}: " + ", ".join(f"`{n}`" for n in buckets[st]) for st in order if buckets[st]]


def build(data: Dict[str, Any], catalog: Dict[str, Dict[str, str]]) -> str:
    xg = (data.get("implementation") or {}).get("xgenia") or {}
    name = data.get("name", "(unnamed)")
    lines: List[str] = [f"# XGENIA build plan: {name}", ""]
    lines.append(f"Spec version: {data.get('version', 'n/a')} | editor: {xg.get('editorVersion', 'n/a')} | rng: `{xg.get('rng', 'n/a')}` | target: `{(data.get('implementation') or {}).get('target', 'xgenia')}`")
    lines.append("")
    if not xg:
        lines.append("> Spec has no `implementation.xgenia` block. Add one (see references/xgenia-node-mapping.md) and re-run.")
        return "\n".join(lines) + "\n"

    lines.append("## Build order")
    lines.append("")
    lines.append("1. Foundation: `Pixi Stage`, `Asset Preloader`, `Pixi UI Scaler`, `SlotMainEngine` / `Pixi Game Loop`, `Bet Mode`.")
    lines.append("2. Fairness / outcome source (section below) - nothing pays out until this is wired.")
    lines.append("3. Features in dependency order (section below): trigger -> logic -> economy -> telemetry -> presentation.")
    lines.append("4. Constraints and compliance nodes.")
    lines.append("5. Progression / retention persistence.")
    lines.append("6. Telemetry monitors and debug charts; run `Slot Simulation` and compare against the spec's economy invariant.")
    lines.append("")

    sections = [("Fairness / outcome source", "fairness"), ("Constraints and compliance", "constraints"),
                ("Progression and retention", "progression"), ("Telemetry monitors", "telemetry"),
                ("Shared presentation", "presentation")]

    # features in dependency order (topological, stable)
    features = [f for f in data.get("features", []) if isinstance(f, dict) and "id" in f]
    by_id = {str(f["id"]): f for f in features}
    done: List[str] = []
    remaining = [str(f["id"]) for f in features]
    while remaining:
        progressed = False
        for fid in list(remaining):
            deps = [str(d) for d in by_id[fid].get("dependsOn", []) if str(d) in by_id]
            if all(d in done for d in deps):
                done.append(fid)
                remaining.remove(fid)
                progressed = True
        if not progressed:  # cycle; append rest as-is
            done.extend(remaining)
            break

    fmap = xg.get("features", {}) or {}
    events = [str(e) for e in (data.get("telemetry") or {}).get("events", [])]

    lines.append("## Features (dependency order)")
    lines.append("")
    for fid in done:
        feat = by_id[fid]
        entry = fmap.get(fid, {}) or {}
        nodes = [str(n) for n in entry.get("nodes", [])]
        lines.append(f"### {feat.get('name', fid)} (`{fid}`, loop: {feat.get('loop', '?')}, status: {feat.get('status', 'n/a')})")
        lines.append("")
        if feat.get("trigger"):
            lines.append(f"- Trigger: {feat['trigger']}")
        if feat.get("mechanic"):
            lines.append(f"- Mechanic: {feat['mechanic']}")
        if feat.get("dependsOn"):
            lines.append("- Depends on: " + ", ".join(f"`{d}`" for d in feat["dependsOn"]))
        if feat.get("acceptance"):
            lines.append(f"- Acceptance: {feat['acceptance']}")
        feat_events = [e for e in events if fid in e or fid.split("_")[0] in e]
        if feat_events:
            lines.append("- Telemetry events to emit: " + ", ".join(f"`{e}`" for e in feat_events))
        lines.append("")
        if not nodes:
            lines.append("> No nodes mapped - run the validator.")
            lines.append("")
            continue
        lines.append("Wiring order:")
        for w in wiring_order(nodes, catalog):
            lines.append(f"- {w}")
        lines.append("")
        groups = group_by_color(nodes, catalog)
        for color in COLOR_ORDER:
            if groups.get(color):
                lines.append(f"{COLOR_LABEL[color]}:")
                lines.extend(node_line(n, catalog) for n in groups[color])
                lines.append("")
        for cc in entry.get("customCode", []) or []:
            lines.append(f"Custom code `{cc.get('node')}`: {cc.get('reason', '')}" + (f" (replaces: {cc['replaces']})" if cc.get("replaces") else ""))
        if entry.get("notes"):
            lines.append(f"Notes: {entry['notes']}")
        lines.append("")

    for title, key in sections:
        nodes = [str(n) for n in ((xg.get(key) or {}).get("nodes", []) or [])]
        if not nodes:
            continue
        lines.append(f"## {title}")
        lines.append("")
        lines.extend(node_line(n, catalog) for n in nodes)
        lines.append("")

    rules = (data.get("constraints") or {}).get("antiExploitRules", []) or []
    if rules:
        lines.append("## Anti-exploit rules to guard on the canvas")
        lines.append("")
        lines.extend(f"- {r}" for r in rules)
        lines.append("")

    lines.append("## Acceptance checklist")
    lines.append("")
    lines.append("- [ ] `validate_game_design_spec.py` passes with 0 errors (warnings answered in handoff).")
    lines.append("- [ ] Every feature's node group ends with a `Telemetry Event`.")
    lines.append("- [ ] `Slot Simulation` RTP matches `constraints.rtpTarget` within tolerance; `RTP Monitor` live value converges.")
    lines.append("- [ ] `Session Limits` / `Reality Check` fire at `constraints.maxSessionMinutes`.")
    lines.append("- [ ] No custom-code node alters a payout that a core node or the RGS book already decided.")
    for ac in (data.get("engineeringHandoff") or {}).get("acceptanceCriteria", []) or []:
        lines.append(f"- [ ] {ac}")
    lines.append("")
    return "\n".join(lines) + "\n"


def main() -> int:
    args = parse_args()
    try:
        data = json.loads(Path(args.input).read_text(encoding="utf-8"))
        catalog = load_catalog(args.catalog)
    except Exception as exc:  # noqa: BLE001
        print(f"error: {exc}")
        return 2
    md = build(data, catalog)
    if args.output:
        Path(args.output).write_text(md, encoding="utf-8")
        print(f"wrote {args.output}")
    else:
        print(md)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
