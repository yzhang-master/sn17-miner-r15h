from __future__ import annotations

import re

_LAYOUT = re.compile(r"(?<=## Function signature\n\n)```js\n.*?\n```\n\n", re.S)
_FIT = "- Use the `fitToUnitCube` pattern (see below) to normalize into [-0.5, 0.5].\n"
_TEXTURE = re.compile(r"(?<=### Procedural DataTexture\n\n)```js\n.*?\n```\n\n", re.S)
_CODES = re.compile(r"(?<=## Failure codes\n\n).*?(\| Rule Code \| Cause \|\n\|[-|]+\|\n).*?(\| `THREE_ALIAS_FORBIDDEN` \|[^\n]*\n)(?:\|[^\n]*(?:\n|$))*", re.S)
_OPENING = re.compile(r"\nExample opening:\n```\n.*?\n```", re.S)
_ENTRY = re.compile(r"^- `F\..*(?:\n  .*)*\n", re.M)
_CALL = re.compile(r"`F\.(\w+)\([^`]*\)`")
_NAME = re.compile(r"\bF\s*=\s*factory404\(THREE\)")
_LOOSE = re.compile(r"\}\s*=\s*F\b|=\s*F\s*[;,)]|\bF\s*\[")
SHORT = {
    "mat": "cached material; kind adds a color texture and a bump map: plain noise wood fabric knit leather brushed plastic rubber stone concrete paper ceramic\n"
           "  stripes checker grid dots tiles quilt perforated scales bark fur; color2 = the darker shade of the pattern, repeat tiles it",
    "paint": "-> DataTexture for labels, prints, dials: set(x, y, hex), rect(x0, y0, x1, y1, hex), disc(cx, cy, r, hex), y runs downward",
    "tex": "-> {map, bump}, 0.5 MB each at size 256", "rbox": "box with rounded edges", "cushion": "soft pad",
    "extrude": "flat part from a 2D outline of [x, y], centered on z, rounded bevel, holes = arrays of [x, y]", "rrectPts": "", "circlePts": "outlines", "shape": "-> THREE.Shape",
    "lathe": "turned part from a bottom-to-top profile; wall = thickness of a hollow vessel with a floor", "tube": "smooth tube through points; r may be a function t -> radius",
    "loft": "smooth body through rounded-rectangle sections", "blob": "organic ellipsoid with noise bumps", "deform": "displaces vertices", "noise": "", "fbm": "", "hash": "0..1 noise",
    "rod": "-> cylinder Mesh from a to b; add it yourself", "group": "-> Group", "repeat": "one InstancedMesh: set dummy.position/rotation/scale per copy",
    "ring": "n copies around the Y axis facing out", "seam": "thin dark groove along points"}
TOGETHER = (("rbox", "cushion"), ("extrude", "rrectPts", "circlePts", "shape"), ("noise", "fbm", "hash"), ("group", "repeat", "ring"))
ALSO = {"tex": {"mat"}}


def _without(text: str, start: str, end: str) -> str:
    i = text.find(start)
    j = text.find(end, i) if i >= 0 else -1
    return text if j < 0 else text[:i] + text[j:]


def used(module: str) -> set[str]:
    if "factory404" not in module:
        return set()
    if not _NAME.search(module) or _LOOSE.search(module):
        return set(SHORT)
    return {name for name in SHORT if re.search(rf"\bF\s*\.\s*{name}\b", module)}


def _entry(whole: str, known: set[str]) -> str:
    calls = {call.group(1): call.group(0) for call in reversed(list(_CALL.finditer(whole)))}
    first = _CALL.search(whole)
    names = next((group for group in TOGETHER if first and first.group(1) in group), (first.group(1),) if first else ())
    if not names or known & {*names, *ALSO.get(names[0], ())} or any(name not in SHORT or name not in calls for name in names):
        return whole
    return "- " + ", ".join(f"{calls[name]} {SHORT[name]}".strip() for name in names) + "\n"


def for_edit(system: str, module: str) -> str:
    text = _LAYOUT.sub("", system, count=1).replace(_FIT, "", 1)
    text = _without(text, "### fitToUnitCube", "### Procedural DataTexture")
    library = "## Factory library" in text
    if library or "DataTexture" in module:
        text = _TEXTURE.sub("", text, count=1)
    text = _without(text, "### Reuse geometry and materials", "## Complete example")
    text = _without(text, "## Complete example", "## Failure codes")
    text = _CODES.sub(lambda found: found.group(1) + found.group(2), text, count=1)
    if library:
        known = used(module)
        text = _ENTRY.sub(lambda found: _entry(found.group(0), known), _OPENING.sub("", text, count=1))
    return text
