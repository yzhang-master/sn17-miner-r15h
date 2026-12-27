from __future__ import annotations

from pathlib import Path

from . import switches

START, END = "## Complete example \u2014 low-poly car\n", "## Failure codes\n"
NOTE = "A finished module for another object, at the level of detail and finish to aim for. Take over how it is built, not its\nparts, sizes or colors."
TITLES = {"car": "convertible car", "dragon": "small dragon with a saddle", "stand": "lemonade stand", "saddle": "leather saddle with harness"}
KINDS = {"hard_object": "car", "creature_or_plant": "dragon", "scene_or_building": "stand", "soft_goods_or_food": "saddle"}
QUESTION = (" Say as `example` what the main object is: \"scene_or_building\" for a building, room, diorama or a group of objects on one ground; \"creature_or_plant\" for a person, animal, "
            "figurine, plant, rock or crystal; \"soft_goods_or_food\" for clothing, shoes, bags, cushions, fabric and food; \"hard_object\" for everything else.")
_CODE = {path.stem: path.read_text(encoding="utf-8").strip() for path in Path(__file__).resolve().with_name("examples").glob("*.txt")} if switches.EXAMPLE else {}
if switches.EXAMPLE and not {"car"} | (set(TITLES) if switches.EXAMPLE == "M" else set()) <= set(_CODE):
    raise RuntimeError("the folder of examples is missing")


def asked(user: str, schema: dict) -> tuple[str, dict]:
    if switches.EXAMPLE != "M":
        return user, schema
    body = schema["format"]["schema"]
    body["required"] = [*body["required"], "example"]
    body["properties"]["example"] = {"type": "string", "enum": list(KINDS)}
    return user + QUESTION, schema


def first_draft(instructions: str, kind: object, library: bool) -> str:
    if not switches.EXAMPLE:
        return instructions
    start = instructions.index(START)
    end = instructions.index(END, start)
    name = KINDS.get(str(kind), "car") if switches.EXAMPLE == "M" else "car"
    if not library and name == "stand":
        name = "car"
    code = _CODE[name if library else f"{name}_free"]
    return f"{instructions[:start]}## Complete example \u2014 {TITLES[name]}\n\n{NOTE}\n\n```js\n{code}\n```\n\n{instructions[end:]}"
