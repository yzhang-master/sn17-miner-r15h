from __future__ import annotations

import base64
import io
import json
import math
import re
from collections import Counter
from functools import lru_cache
from typing import Any

from PIL import Image

from . import switches
from .budget import CREDIT_LIMIT, PRICING, RESERVE_OUTPUT, call_credits

LINE = CREDIT_LIMIT - CREDIT_LIMIT // 60
VIEW_TOKENS = 1230
EARLIEST = 3
WHOLE_UNTIL = 8
GROWTH = 900
PLANNED, ADDED = 1.05, 1.25
WHOLE_ROUNDS = 3
WANT = 2
FIRST_ROOM, NEXT_ROOM = 14_000, 10_000
LEAST = 0.5
MOST_EDITS = 5
MEAN, FULL = 1.06, 1.2
XHIGH_CAP, XHIGH_LEAST = 30_000, 26_000
XHIGH_SHARE = 0.52
START = 0.7
LIGHT, LIGHT_START = 1.4, 1.2
EDIT_GROWTH = 1400
GATE_OUT = 240
RENDERS = 24

_PIECES = re.compile(r"[^\r\nA-Za-z0-9]?[A-Z]*[a-z]+(?:'(?:[sStTmMdD]|[rR][eE]|[vV][eE]|[lL][lL]))?"
                     r"|[^\r\nA-Za-z0-9]?[A-Z]+[a-z]*(?:'(?:[sStTmMdD]|[rR][eE]|[vV][eE]|[lL][lL]))?"
                     r"|[0-9]{1,3}| ?[^\sA-Za-z0-9]+[\r\n/]*|\s*[\r\n]+|\s+(?!\S)|\s+", re.ASCII)


@lru_cache(maxsize=64)
def text_tokens(text: str) -> int:
    words = letters = digits = spaces = signs = more = 0
    for piece, count in Counter(_PIECES.findall(text)).items():
        size, last = len(piece), piece[-1]
        if piece[0] in "0123456789":
            digits += count
        elif last.isascii() and last.isalpha():
            words += count
            letters += count * max(0, size - 3)
        elif piece.isspace():
            spaces += count
        else:
            signs += count
            more += count * max(0, size - 2)
    others = 0 if text.isascii() else sum(ord(sign) > 127 for sign in text)
    return math.ceil(1.02 * (1.115 * words + 0.113 * letters + 1.502 * digits + 0.704 * spaces + 0.692 * signs + 0.427 * more) + 1.5 * others) + 4


def picture_tokens(url: str) -> int:
    data = url.partition(",")[2]
    if not data:
        return VIEW_TOKENS
    width, height = Image.open(io.BytesIO(base64.b64decode(data))).size
    return 6 * math.ceil(width / 32) * math.ceil(height / 32) // 5 + 2


def input_tokens(call: Any) -> int:
    total = 6 + text_tokens(call.instructions) + (len(json.dumps(call.text)) // 3 if call.text else 0)
    for item in call.content:
        total += picture_tokens(item["image_url"]) if item["type"] == "input_image" else text_tokens(item["text"])
    return total


def edit_output(size: int, before: tuple[int, ...] = ()) -> int:
    return round(3200 + 0.27 * size + 0.28 * before[-1]) if before else round(4900 + 0.45 * size)


def light_output(size: int) -> int:
    return round(300 + 0.21 * size)


class Planner:

    stretch = 1.0
    mark = last_round = 0.0
    edits_made = extra_made = 0
    edits_before: tuple[int, ...] = ()

    def tokens(self, call: Any) -> int:
        key = (len(call.instructions), *(len(item.get("text") or item.get("image_url") or "") for item in call.content))
        if getattr(call, "counted", (None, 0))[0] != key:
            call.counted = (key, input_tokens(call))
        return math.ceil(call.counted[1] * self.stretch)

    def worst(self, call: Any, output: int = 0) -> float:
        if not output:
            output = (min(call.reserve_output, call.max_output_tokens) if call.reserve_output
                      else RESERVE_OUTPUT.get((call.model, call.max_output_tokens), call.max_output_tokens))
        return call_credits(call.model, self.tokens(call), output)

    def note_use(self, call: Any, usage: Any) -> None:
        from . import pipeline as p
        used, _ = getattr(usage, "input_tokens", 0) or 0, self.tokens(call)
        if used > call.counted[1]:
            with self.budget._lock:
                self.stretch = max(self.stretch, 1.02 * used / call.counted[1])
        if call.model == p.LATE and call.request_id >= p.REWRITE_BASE:
            self.edits_made += 1
            if call.effort in ("high", "xhigh"):
                self.edits_before = (*self.edits_before, int((getattr(usage, "output_tokens", 0) or 0) * (XHIGH_SHARE if call.effort == "xhigh" else 1)))

    def held_back(self) -> float:
        return self.end_reserve + self.readings_held()

    def questions(self, output: int) -> float:
        from . import pipeline as p
        if not switches.LATE_GATE:
            return 0.0
        return sum(self.worst(self.ask_call(0, b"", b"", angle, p.LATE_ASK), output) for angle in p.GATE_ANGLES)

    def edit_cap(self, call: Any) -> int:
        from . import pipeline as p
        rate = PRICING["models"][call.model]
        left = (LINE - self.budget.credits - self.held_back() - self.questions(p.LATE_ASK)
                - self.tokens(call) * rate["input_credits_per_token"])
        cap = int(left // rate["output_credits_per_token"])
        if self.scratch and self.edits_made + 1 < self.most_edits():
            after = (self.tokens(call) + EDIT_GROWTH) * rate["input_credits_per_token"] + self.questions(p.LATE_ASK) + NEXT_ROOM * rate["output_credits_per_token"]
            cap = max(min(cap, FIRST_ROOM), int((left - after) // rate["output_credits_per_token"]))
        return max(1, cap)

    def most_edits(self) -> int:
        return 3 if self.scratch else MOST_EDITS

    def sol_edit_fits(self, index: int, module: Any) -> bool:
        from . import pipeline as p
        step, rate = self.plan.steps[index], PRICING["models"][p.LATE]
        edit = self.rewrite_call(p.REWRITE_BASE * (index + 1), *step.rewrites[0], module, "", (self.gate_notes if "gate" in step.info else "") + step.nudge, True, step.numbered)
        late = self.tokens(self.probe(index, self.edit_step(), module, p.LATE, "high")) * rate["input_credits_per_token"] + self.questions(p.LATE_ASK)
        asks = sum(self.worst(self.ask_call(0, b"", b"", angle, p.GATE_LOW_MAX_OUTPUT)) for angle in p.GATE_ANGLES)
        need = (self.worst(edit, edit.max_output_tokens) + asks + 2 * late + (2 * GROWTH + EDIT_GROWTH) * rate["input_credits_per_token"]
                + (FIRST_ROOM + NEXT_ROOM) * rate["output_credits_per_token"])
        return self.budget.credits + need + self.held_back() <= LINE

    def probe(self, index: int, step: Any, module: Any, model: str, effort: str) -> Any:
        from . import pipeline as p
        insets = getattr(self, "insets_for", None)
        call = self.rewrite_call(p.REWRITE_BASE * (index + 1), model, effort, module, "",
                                 (self.gate_notes if "gate" in step.info else "") + step.nudge, True)
        if hasattr(self, "insets_for"):
            self.insets_for = insets
        return call

    def first_edit(self) -> int:
        from . import pipeline as p
        return next(i for i, step in enumerate(self.plan.steps) if step.rewrites and step.rewrites[0][0] == p.LATE)

    def edit_step(self) -> Any:
        return self.plan.steps[min(self.first_edit() + self.edits_made, len(self.plan.steps) - 1)]

    def edits(self, room: float, fixed: float, size: int) -> tuple[int, int]:
        from . import pipeline as p
        rate = PRICING["models"][p.LATE]
        price, high = rate["output_credits_per_token"], 0
        before: tuple[int, ...] = ()
        while high < MOST_EDITS:
            usual = edit_output(size, before)
            if room < fixed + min(FULL * usual, p.ASTRA_MAX_OUTPUT) * price:
                return high, int(switches.SECOND_MEDIUM and high == 1 and room >= fixed + LIGHT * light_output(size) * price)
            high += 1
            room -= fixed + MEAN * usual * price
            before = (*before, usual)
            size += EDIT_GROWTH
            fixed += EDIT_GROWTH * rate["input_credits_per_token"]
        return high, 0

    def choose(self, index: int, module: Any) -> str:
        from . import patch
        from . import pipeline as p
        if self.scratch:
            return "plan" if index < self.first_edit() and self.sol_edit_fits(index, module) else "edit"
        self.last_round, self.mark = self.budget.credits - self.mark, self.budget.credits
        if index < EARLIEST:
            return "plan"
        first = self.first_edit()
        rate = PRICING["models"][p.LATE]["input_credits_per_token"]
        size = text_tokens(patch.numbered(module.raw))
        edit = self.probe(index, self.edit_step(), module, p.LATE, "high")
        fixed = self.tokens(edit) * rate + self.questions(GATE_OUT)
        room = LINE - self.budget.credits - self.held_back()
        now = self.edits(room, fixed, size)
        if not now[0]:
            if edit.max_output_tokens >= LEAST * edit_output(size):
                return "edit"
            return "plan" if index < first else "old"
        if WHOLE_ROUNDS and index >= WHOLE_ROUNDS:
            return "edit"
        later = self.edits(room - (PLANNED if index < first else ADDED) * self.last_round, fixed + GROWTH * rate, size + GROWTH)
        if index < first:
            return "whole" if later >= min(now, (WANT, 0)) else "edit"
        spare = index < WHOLE_UNTIL and not hasattr(p, "LAST_CALL") and not self.renderer.over(p.CHAIN_ROOM + RENDERS)
        return "whole" if spare and later >= now else "edit"

    def next_edit(self, index: int, step: Any, module: Any) -> tuple[tuple[str, str], ...]:
        from . import patch
        from . import pipeline as p
        size = text_tokens(patch.numbered(module.raw))
        if not self.edits_made and not self.scratch and self.probe(index, step, module, p.LATE, "xhigh").max_output_tokens >= XHIGH_LEAST:
            return ((p.LATE, "xhigh"),)
        cap = self.probe(index, step, module, p.LATE, "high").max_output_tokens
        share = START if self.edits_made else min(START, LEAST)
        if self.edits_made < self.most_edits() and cap >= min(share * edit_output(size, self.edits_before), p.ASTRA_MAX_OUTPUT):
            return ((p.LATE, "high"),)
        if switches.SECOND_MEDIUM and self.edits_made == 1 and cap >= LIGHT_START * light_output(size):
            return ((p.LATE, "medium"),)
        if 0 < self.edits_made < MOST_EDITS and self.extra_made < switches.EXTRA_EDITS and cap >= switches.EXTRA_CAP:
            self.extra_made += 1
            return ((p.LATE, "medium"),)
        if not hasattr(p, "LAST_CALL") or self.last_used >= p.LAST_TIMES or not self.edits_made:
            return ()
        self.last = True
        if self.probe(index, step, module, *p.LAST_CALL).max_output_tokens < p.LAST_NEED:
            self.last = False
            return ()
        self.last_used += 1
        return (p.LAST_CALL,)
