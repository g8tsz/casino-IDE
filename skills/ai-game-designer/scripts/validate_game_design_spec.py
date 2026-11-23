#!/usr/bin/env python3
"""Validate an AI game design spec contract.

Checks the required design sections (loops, features, systems, constraints,
telemetry) and, when the spec carries an ``implementation.xgenia`` block, checks
that every feature, constraint and telemetry signal is mapped onto known XGENIA
core nodes (catalog: references/xgenia-nodes.json).

Exit codes: 0 pass, 1 validation errors, 2 could not read input.
Runs on Python 3.8+ with no third-party packages, so it works in Claude Code,
Codex CLI and ChatGPT's code-execution sandbox alike.
"""

from __future__ import annotations

import argparse
import difflib
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

REQUIRED_LOOPS = ("core", "progression", "retention")
CUSTOM_CODE_NODES = {"Expression", "Function", "Script", "Simple JavaScript", "CSS Definition"}
RNG_REQUIREMENTS: Dict[str, List[List[str]]] = {
    # each inner list is an "any of" group; every group must be satisfied
    "server-seeded": [["Server Seed Generator"], ["Calculate Roll", "Calculate PF Array Draw"],
                      ["Verify Commitment", "Verify Fairness"]],
    "isaac": [["ISAAC RNG", "ISAAC RNG Array"]],
    "trng": [["TRNG", "TRNG Array"]],
    "rgs-books": [["REST", "REST Node", "Request"]],
}
PROGRESS_NODES = {"Player Progress", "Progressive Meter", "Counter", "Save Game Session"}
METRIC_MONITORS = {
    "rtp": "RTP Monitor",
    "hit": "Hit Frequency Monitor",
    "volatil": "Volatility Monitor",
}
MAX_CUSTOM_CODE_WARN = 4


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--input", required=True, help="Path to game_design_spec.json")
    parser.add_argument("--catalog", default=None,
                        help="Path to xgenia-nodes.json (default: ../references/xgenia-nodes.json next to this script)")
    parser.add_argument("--format", choices=("json", "md"), default="json", help="Report format")
    parser.add_argument("--warnings-as-errors", action="store_true", help="Fail on warnings too")
    parser.add_argument("--require-xgenia", action="store_true",
                        help="Fail if the spec has no implementation.xgenia block")
    return parser.parse_args()


def load_catalog(path: Optional[str]) -> Set[str]:
    candidates = []
    if path:
        candidates.append(Path(path))
    here = Path(__file__).resolve().parent
    candidates.append(here.parent / "references" / "xgenia-nodes.json")
    candidates.append(here / "xgenia-nodes.json")
    for cand in candidates:
        if cand.exists():
            data = json.loads(cand.read_text(encoding="utf-8"))
            names: Set[str] = set()
            for cat in data.get("categories", []):
                for node in cat.get("nodes", []):
                    names.add(str(node["name"]))
            return names
    return set()


def _str_list(value: Any) -> List[str]:
    if isinstance(value, list):
        return [str(v) for v in value]
    return []


def validate_design(data: Dict[str, Any], errors: List[str], warnings: List[str]) -> Dict[str, Any]:
    for key in ("name", "loops", "features", "systems", "constraints", "telemetry"):
        if key not in data:
            errors.append(f"missing top-level key '{key}'")

    loops = data.get("loops", {})
    features = data.get("features", [])
    systems = data.get("systems", {})
    constraints = data.get("constraints", {})
    telemetry = data.get("telemetry", {})

    if not isinstance(loops, dict):
        errors.append("loops must be object")
        loops = {}
    for loop_name in REQUIRED_LOOPS:
        if loop_name not in loops:
            errors.append(f"loops missing '{loop_name}'")
        elif isinstance(loops[loop_name], dict) and not loops[loop_name].get("description"):
            warnings.append(f"loops.{loop_name} has no description")

    if not isinstance(features, list) or not features:
        errors.append("features must be non-empty array")
        features = []
    feature_ids: Set[str] = set()
    feature_loops: Dict[str, str] = {}
    for i, feat in enumerate(features):
        if not isinstance(feat, dict):
            errors.append(f"features[{i}] must be object")
            continue
        missing = [k for k in ("id", "loop", "dependsOn") if k not in feat]
        for key in missing:
            errors.append(f"features[{i}] missing '{key}'")
        if missing:
            continue
        fid = str(feat["id"])
        loop = str(feat["loop"])
        deps = feat["dependsOn"]
        if fid in feature_ids:
            errors.append(f"duplicate feature id '{fid}'")
        feature_ids.add(fid)
        feature_loops[fid] = loop
        if loop not in REQUIRED_LOOPS:
            errors.append(f"features[{i}] unknown loop '{loop}'")
        if not isinstance(deps, list):
            errors.append(f"features[{i}].dependsOn must be array")

    # dependency graph: unknown deps, self-deps, cycles
    graph: Dict[str, List[str]] = {}
    for i, feat in enumerate(features):
        if not isinstance(feat, dict) or "id" not in feat or not isinstance(feat.get("dependsOn"), list):
            continue
        fid = str(feat["id"])
        graph[fid] = []
        for dep in feat["dependsOn"]:
            dep_id = str(dep)
            if dep_id not in feature_ids:
                errors.append(f"features[{i}] references unknown dependency '{dep_id}'")
            elif dep_id == fid:
                errors.append(f"features[{i}] '{fid}' depends on itself")
            else:
                graph[fid].append(dep_id)
    state: Dict[str, int] = {}

    def visit(node: str, stack: List[str]) -> None:
        state[node] = 1
        for nxt in graph.get(node, []):
            if state.get(nxt) == 1:
                cycle = " -> ".join(stack + [node, nxt])
                errors.append(f"feature dependency cycle: {cycle}")
            elif state.get(nxt) is None:
                visit(nxt, stack + [node])
        state[node] = 2

    for fid in graph:
        if state.get(fid) is None:
            visit(fid, [])

    if not isinstance(systems, dict):
        errors.append("systems must be object")
        systems = {}
    economy = systems.get("economy", {})
    progression = systems.get("progression", {})
    if not isinstance(economy, dict):
        errors.append("systems.economy must be object")
        economy = {}
    if not isinstance(progression, dict):
        errors.append("systems.progression must be object")
        progression = {}

    sources = economy.get("sources", [])
    sinks = economy.get("sinks", [])
    if not isinstance(sources, list) or len(sources) == 0:
        errors.append("systems.economy.sources must be non-empty array")
        sources = []
    if not isinstance(sinks, list) or len(sinks) == 0:
        errors.append("systems.economy.sinks must be non-empty array")
        sinks = []
    for i, src in enumerate(sources):
        if isinstance(src, dict) and src.get("from") and str(src["from"]) not in feature_ids:
            errors.append(f"systems.economy.sources[{i}].from '{src['from']}' is not a feature id")

    gates = progression.get("gates", [])
    if not isinstance(gates, list):
        errors.append("systems.progression.gates must be array")
        gates = []
    for i, gate in enumerate(gates):
        if not isinstance(gate, dict):
            errors.append(f"systems.progression.gates[{i}] must be object")
            continue
        if "id" not in gate or "unlockCondition" not in gate:
            errors.append(f"systems.progression.gates[{i}] missing id or unlockCondition")
        if gate.get("grants") and str(gate["grants"]) not in feature_ids:
            warnings.append(f"systems.progression.gates[{i}].grants '{gate['grants']}' is not a feature id")
    if gates and "progression" in loops and not any(l == "progression" for l in feature_loops.values()):
        warnings.append("progression gates exist but no feature is assigned to the 'progression' loop")

    if not isinstance(constraints, dict):
        errors.append("constraints must be object")
        constraints = {}
    for k in ("maxSessionMinutes", "maxDailyReward", "antiExploitRules"):
        if k not in constraints:
            errors.append(f"constraints missing '{k}'")
    if "antiExploitRules" in constraints and not isinstance(constraints.get("antiExploitRules"), list):
        errors.append("constraints.antiExploitRules must be array")
    elif isinstance(constraints.get("antiExploitRules"), list) and not constraints["antiExploitRules"]:
        warnings.append("constraints.antiExploitRules is empty; repeatable actions have no exploit guard")
    rtp = constraints.get("rtpTarget")
    if isinstance(rtp, (int, float)) and not (0.90 <= float(rtp) <= 0.98):
        warnings.append(f"constraints.rtpTarget {rtp} is outside the Stake approval band 0.90-0.98")

    if not isinstance(telemetry, dict):
        errors.append("telemetry must be object")
        telemetry = {}
    events = telemetry.get("events", [])
    metrics = telemetry.get("metrics", [])
    if not isinstance(events, list) or len(events) == 0:
        errors.append("telemetry.events must be non-empty array")
        events = []
    if not isinstance(metrics, list) or len(metrics) == 0:
        errors.append("telemetry.metrics must be non-empty array")
        metrics = []

    return {
        "feature_ids": feature_ids,
        "feature_loops": feature_loops,
        "sources": sources,
        "sinks": sinks,
        "gates": gates,
        "constraints": constraints,
        "events": _str_list(events),
        "metrics": _str_list(metrics),
    }


def validate_xgenia(data: Dict[str, Any], ctx: Dict[str, Any], catalog: Set[str],
                    errors: List[str], warnings: List[str]) -> Dict[str, Any]:
    impl = data.get("implementation")
    if not isinstance(impl, dict) or not isinstance(impl.get("xgenia"), dict):
        return {"present": False}
    xg: Dict[str, Any] = impl["xgenia"]
    if not catalog:
        errors.append("implementation.xgenia present but xgenia-nodes.json catalog not found (pass --catalog)")
        return {"present": True}

    known = set(catalog) | set(_str_list(xg.get("moduleNodes", [])))
    all_nodes: List[str] = []

    def check_nodes(nodes: Any, where: str) -> List[str]:
        if not isinstance(nodes, list):
            errors.append(f"{where}.nodes must be array")
            return []
        out = []
        for n in nodes:
            name = str(n)
            out.append(name)
            all_nodes.append(name)
            if name not in known:
                hint = difflib.get_close_matches(name, sorted(known), n=1, cutoff=0.6)
                suffix = f" (did you mean '{hint[0]}'?)" if hint else ""
                errors.append(f"{where}: unknown XGENIA node '{name}'{suffix}")
        return out

    feature_ids: Set[str] = ctx["feature_ids"]
    fmap = xg.get("features")
    if not isinstance(fmap, dict):
        errors.append("implementation.xgenia.features must be object keyed by feature id")
        fmap = {}
    for fid in sorted(feature_ids):
        if fid not in fmap:
            errors.append(f"implementation.xgenia.features missing entry for feature '{fid}'")
    custom_total = 0
    for fid, entry in fmap.items():
        where = f"implementation.xgenia.features.{fid}"
        if fid not in feature_ids:
            errors.append(f"{where} does not match any features[].id")
        if not isinstance(entry, dict):
            errors.append(f"{where} must be object")
            continue
        nodes = check_nodes(entry.get("nodes", []), where)
        if not nodes:
            errors.append(f"{where}.nodes must list at least one node")
        if "Telemetry Event" not in nodes:
            warnings.append(f"{where}: feature emits no 'Telemetry Event'")
        for j, cc in enumerate(entry.get("customCode", []) or []):
            custom_total += 1
            cw = f"{where}.customCode[{j}]"
            if not isinstance(cc, dict):
                errors.append(f"{cw} must be object")
                continue
            if str(cc.get("node")) not in CUSTOM_CODE_NODES:
                errors.append(f"{cw}.node must be one of {sorted(CUSTOM_CODE_NODES)}")
            if not str(cc.get("reason", "")).strip():
                errors.append(f"{cw} needs a 'reason' (why no core node fits)")
    if custom_total > MAX_CUSTOM_CODE_WARN:
        warnings.append(f"{custom_total} custom-code nodes declared; prefer core nodes (threshold {MAX_CUSTOM_CODE_WARN})")

    tel_nodes = check_nodes((xg.get("telemetry") or {}).get("nodes", []), "implementation.xgenia.telemetry")
    if "Telemetry Event" not in tel_nodes:
        errors.append("implementation.xgenia.telemetry.nodes must include 'Telemetry Event'")
    metrics_lower = " ".join(ctx["metrics"]).lower()
    for needle, monitor in METRIC_MONITORS.items():
        if needle in metrics_lower and monitor not in tel_nodes:
            warnings.append(f"telemetry.metrics mention '{needle}' but '{monitor}' is not in implementation.xgenia.telemetry.nodes")

    con_nodes = check_nodes((xg.get("constraints") or {}).get("nodes", []), "implementation.xgenia.constraints")
    if ctx["constraints"].get("maxSessionMinutes") is not None and not ({"Session Limits", "Reality Check"} & set(con_nodes)):
        errors.append("constraints.maxSessionMinutes is set but implementation.xgenia.constraints.nodes has neither 'Session Limits' nor 'Reality Check'")

    rng = xg.get("rng")
    fair_nodes = check_nodes((xg.get("fairness") or {}).get("nodes", []), "implementation.xgenia.fairness")
    if rng not in RNG_REQUIREMENTS:
        errors.append(f"implementation.xgenia.rng must be one of {sorted(RNG_REQUIREMENTS)} (got {rng!r})")
    else:
        pool = set(fair_nodes) | set(all_nodes)
        for group in RNG_REQUIREMENTS[rng]:
            if not (set(group) & pool):
                errors.append(f"rng '{rng}' requires one of {group} in implementation.xgenia.fairness.nodes")
        if rng == "rgs-books" and "Calculate Winnings" in all_nodes:
            warnings.append("rng is 'rgs-books': 'Calculate Winnings' must be presentation-only; the book's payoutMultiplier is authoritative")

    prog_nodes = check_nodes((xg.get("progression") or {}).get("nodes", []), "implementation.xgenia.progression")
    if ctx["gates"] and not (PROGRESS_NODES & (set(prog_nodes) | set(all_nodes))):
        warnings.append("progression gates exist but no progress node (Player Progress / Progressive Meter / Counter / Save Game Session) is mapped")
    check_nodes((xg.get("presentation") or {}).get("nodes", []), "implementation.xgenia.presentation")

    return {"present": True, "rng": rng, "nodeCount": len(set(all_nodes)), "customCode": custom_total}


def render_md(summary: Dict[str, Any]) -> str:
    lines = [f"# Design spec validation: {summary.get('name') or '(unnamed)'}", ""]
    lines.append(f"**Result:** {'PASS' if summary['passed'] else 'FAIL'}")
    c = summary["counts"]
    lines.append(f"Features {c['features']} | sources {c['sources']} | sinks {c['sinks']} | gates {c['gates']} | events {c['events']} | metrics {c['metrics']}")
    xg = summary.get("xgenia", {})
    if xg.get("present"):
        lines.append(f"XGENIA mapping: rng `{xg.get('rng')}`, {xg.get('nodeCount', 0)} distinct nodes, {xg.get('customCode', 0)} custom-code nodes")
    else:
        lines.append("XGENIA mapping: not present")
    lines.append("")
    lines.append("## Errors" if summary["errors"] else "## Errors: none")
    lines.extend(f"- {e}" for e in summary["errors"])
    lines.append("")
    lines.append("## Warnings" if summary["warnings"] else "## Warnings: none")
    lines.extend(f"- {w}" for w in summary["warnings"])
    return "\n".join(lines) + "\n"


def main() -> int:
    args = parse_args()
    path = Path(args.input)
    if not path.exists():
        print(json.dumps({"passed": False, "errors": [f"input not found: {path}"]}))
        return 2
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"passed": False, "errors": [f"invalid JSON: {exc}"]}))
        return 2
    if not isinstance(data, dict):
        print(json.dumps({"passed": False, "errors": ["root must be object"]}))
        return 2

    errors: List[str] = []
    warnings: List[str] = []
    ctx = validate_design(data, errors, warnings)
    xg = validate_xgenia(data, ctx, load_catalog(args.catalog), errors, warnings)
    if args.require_xgenia and not xg.get("present"):
        errors.append("--require-xgenia: spec has no implementation.xgenia block")

    passed = not errors and not (args.warnings_as_errors and warnings)
    summary = {
        "name": data.get("name"),
        "passed": passed,
        "counts": {
            "features": len(ctx["feature_ids"]),
            "sources": len(ctx["sources"]),
            "sinks": len(ctx["sinks"]),
            "gates": len(ctx["gates"]),
            "events": len(ctx["events"]),
            "metrics": len(ctx["metrics"]),
        },
        "xgenia": xg,
        "errors": errors,
        "warnings": warnings,
    }
    if args.format == "md":
        print(render_md(summary))
    else:
        print(json.dumps(summary, separators=(",", ":")))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
