from __future__ import annotations

import base64
import io
import json
import re
from collections.abc import Sequence
from decimal import Decimal

from PIL import Image

STEPS = ((25, 20), (15, 10))
MOST = 10
FLAT = 45
READINGS = 2
LEVEL = ()
NEWER_ONLY = False
MAX_OUTPUT, MIN_OUTPUT = 4096, 2048
SYSTEM = "You are a 3D artist who sets up a camera so that a model is seen exactly as in a photo. You answer in the JSON format asked for."
USER = (
    "How far above the object does the camera of this photo stand? Give the angle in degrees between the line from the camera to the middle of the object and the horizontal plane: "
    "0 = the camera is level with the middle of the object, 20 = it looks down on it at 20 degrees, 90 = straight from above, minus = from below.\n"
    "Read it from what is horizontal in reality: a horizontal circle (a rim, a plate, a wheel lying flat, a round base) looks like an ellipse whose height divided by its width is the sine of the angle; "
    "of a flat top, a deck, a ground plate or a floor only a line is seen at 0 degrees and more and more of its surface the higher the camera is; vertical edges get shorter by the cosine. "
    "If the object itself lies tilted, use the ground it would stand on.\n"
    "First name the parts you read it from and the angle each gives, then the best single number and how far off it may be.")
SCHEMA = {"format": {"type": "json_schema", "name": "camera_height", "strict": True, "schema": {
    "type": "object", "additionalProperties": False, "required": ["cues", "degrees", "uncertainty"],
    "properties": {"cues": {"type": "array", "items": {"type": "string"}}, "degrees": {"type": "number"}, "uncertainty": {"type": "number"}}}}}
_SIZE = "const __low = new THREE.Box3().setFromObject(root, true).getSize(new THREE.Vector3());\n"
_BAKE = "  __bake404(THREE, root);\n"
_LINE = re.compile(r"  (?:(?:else )?if \(.*\) )?root\.rotation\.x = [^;\n]+;")
_LOW = re.compile(r"(?<=\n)  if \(__low\.y < 0\.5 \* Math\.max\(__low\.x, __low\.z\)[^\n]*\) root\.rotation\.x = (\d+) \* Math\.PI / 180;\n")
_VERY_LOW = "root.rotation.x = Math.max(root.rotation.x, 30 * Math.PI / 180);"
LEAST, WHOLE, SLACK = 3, 15, 5


def low_leans(said: int, heights: Sequence[Decimal]) -> tuple[int, int]:
    mean = sum(heights) / len(heights) if heights else Decimal(0)
    if mean < LEAST:
        return 0, 0
    whole = int(mean + Decimal("0.5"))
    if mean < WHOLE:
        return whole, whole
    return min(said, max(WHOLE, whole + SLACK)), min(30, max(WHOLE, whole + SLACK))


def low(source: str, heights: Sequence[Decimal]) -> str | None:
    lines = list(_LOW.finditer(source))
    if len(lines) != 1 or source.count(_VERY_LOW) != 1:
        return None
    lean, least = low_leans(int(lines[0][1]), heights)
    return (source[:lines[0].start(1)] + str(lean) + source[lines[0].end(1):]).replace(_VERY_LOW, _VERY_LOW.replace("30", str(least)))


def concerns(photo: bytes) -> bool:
    if not NEWER_ONLY:
        return True
    with Image.open(io.BytesIO(photo)) as image:
        return max(image.size) > 1200


def content(photo: bytes) -> list[dict]:
    with Image.open(io.BytesIO(photo)) as image:
        target = image.convert("RGB")
    target.thumbnail((768, 768))
    buffer = io.BytesIO()
    target.save(buffer, "PNG")
    url = "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
    return [{"type": "input_text", "text": USER}, {"type": "input_image", "image_url": url, "detail": "high"}]


def height(reply: str) -> Decimal | None:
    try:
        value = json.loads(reply, parse_float=Decimal, parse_int=Decimal)["degrees"]
        return value if type(value) is Decimal and value.is_finite() and -90 <= value <= 90 else None
    except (ValueError, TypeError, KeyError, ArithmeticError):
        return None


def lean_for(heights: Sequence[Decimal]) -> int:
    if not heights or sum(heights) > FLAT * len(heights):
        return 0
    lean = next((lean for least, lean in STEPS if sum(heights) >= least * len(heights)), 0)
    return 0 if lean in LEVEL else min(lean, MOST)


def leaned(source: str, lean: int) -> str | None:
    start, end = source.rfind(_SIZE), source.rfind(_BAKE)
    if start < 0 or end < start or not all(_LINE.fullmatch(x) for x in source[start + len(_SIZE):end].splitlines()):
        return None
    return source[:end] + f"  if (root.rotation.x === 0) root.rotation.x = {lean} * Math.PI / 180;\n" + source[end:]
