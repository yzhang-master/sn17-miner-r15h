from __future__ import annotations

import io
import math
from collections.abc import Callable, Sequence
from decimal import ROUND_HALF_EVEN, Decimal

import numpy as np
from PIL import Image

from . import measure_own, photo_lean

TURNS = (-60, -45, -30, -15, 0, 15, 30, 45, 60)
FIRST, SIDE_OF = (-30, 0, 30), {1: (15, 45, 60), -1: (-15, -45, -60)}
SMALLEST, LARGEST = 20, 40
GAIN = 110
LEAST = 800
ALIKE = 20
COLOURS = 85
CELL = 8
STEP = 5
SIDE, GROUND = 384, "ff00ff"
RADIUS, FIELD = 4.0, 30.0
EDGE = 3
_SIZE, _BAKE = photo_lean._SIZE, photo_lean._BAKE
Draw = Callable[[str, tuple[int, ...], float], bytes]


def camera_height(heights: Sequence[Decimal]) -> float | None:
    if not heights or sum(heights) > photo_lean.FLAT * len(heights):
        return None
    return float((sum(heights) / len(heights)).quantize(Decimal("0.1"), ROUND_HALF_EVEN))


def photo_outline(photo: bytes) -> tuple[np.ndarray, np.ndarray] | None:
    found = measure_own.photo_mask(photo)
    if found is None:
        return None
    mask = np.asarray(found[0], bool)
    if mask[:EDGE].any() or mask[-EDGE:].any() or mask[:, :EDGE].any() or mask[:, -EDGE:].any():
        return None
    return filled(mask), np.asarray(found[1]).astype(np.int64)


def tiles(picture: bytes, count: int) -> list[tuple[np.ndarray, np.ndarray]] | None:
    with Image.open(io.BytesIO(picture)) as image:
        rgb = np.asarray(image.convert("RGB")).astype(np.int64)
    columns = math.isqrt(count - 1) + 1
    rows = -(-count // columns)
    if rgb.shape != (rows * SIDE, columns * SIDE, 3):
        return None
    ground = np.array([int(GROUND[i:i + 2], 16) for i in (0, 2, 4)], np.int64)
    found = []
    for k in range(count):
        y, x = k // columns * SIDE, k % columns * SIDE
        tile = rgb[y:y + SIDE, x:x + SIDE]
        mask = np.abs(tile - ground).max(-1) > 8
        if mask.sum() < 400 or mask[0].any() or mask[-1].any() or mask[:, 0].any() or mask[:, -1].any():
            return None
        found.append((mask, tile))
    return found


def filled(mask: np.ndarray) -> np.ndarray:
    reach = np.logical_or.accumulate
    rows = reach(mask, 1) & reach(mask[:, ::-1], 1)[:, ::-1]
    columns = reach(mask, 0) & reach(mask[::-1], 0)[::-1]
    return rows & columns


def _middle(mask: np.ndarray) -> tuple[float, float]:
    out = []
    for axis in (0, 1):
        reach = np.cumsum(mask.sum(axis))
        total = int(reach[-1])
        out.append((int(np.searchsorted(reach * 100, total)) + int(np.searchsorted(reach * 100, 99 * total)) + 1) / 2)
    return out[0], out[1]


def laid(outline: np.ndarray, target: np.ndarray) -> tuple[int, np.ndarray, np.ndarray]:
    side, size = len(target), len(outline)
    padded = np.zeros((size + 1, size + 1), bool)
    padded[:size, :size] = outline
    area, grid = int(target.sum()), np.arange(side) + 0.5
    (ax, ay), (bx, by) = _middle(outline), _middle(target)

    def under(place: list[float]) -> tuple[np.ndarray, np.ndarray]:
        scale, dx, dy = place
        ix = np.floor((grid - bx - dx) / scale + ax)
        iy = np.floor((grid - by - dy) / scale + ay)
        return np.where((ix < 0) | (ix >= size), size, ix).astype(np.int64), np.where((iy < 0) | (iy >= size), size, iy).astype(np.int64)

    def common(place: list[float]) -> float:
        ix, iy = under(place)
        there = padded[iy][:, ix]
        both = int(np.count_nonzero(there & target))
        return both / (int(np.count_nonzero(there)) + area - both)

    place = [math.sqrt(area / int(outline.sum())), 0.0, 0.0]
    best, grow, move = common(place), 1.0625, 6.0
    for _ in range(5):
        while True:
            before = best
            for index in range(3):
                for sign in (1, -1):
                    while True:
                        other = list(place)
                        if index:
                            other[index] += sign * move
                        else:
                            other[0] = other[0] * grow if sign > 0 else other[0] / grow
                        value = common(other)
                        if value <= best:
                            break
                        best, place = value, other
            if best - before < 0.0001:
                break
        grow, move = 1.0 + (grow - 1.0) / 2, move / 2
    return math.floor(best * 1000 + 0.5), *under(place)


def colour_gap(mask: np.ndarray, colours: np.ndarray, ix: np.ndarray, iy: np.ndarray, target: np.ndarray, photo: np.ndarray) -> int | None:
    padded, painted = np.zeros((SIDE + 1, SIDE + 1), bool), np.zeros((SIDE + 1, SIDE + 1, 3), np.int64)
    padded[:SIDE, :SIDE], painted[:SIDE, :SIDE] = mask, colours
    both = (padded[iy][:, ix] & target)[..., None]
    cells = len(target) // CELL
    summed = lambda x: x.reshape(cells, CELL, cells, CELL, -1).sum((1, 3)).reshape(cells * cells, -1)
    count, off = summed(both.astype(np.int64)), summed((painted[iy][:, ix] - photo) * both)
    use = count[:, 0] >= CELL * CELL // 2
    if int(use.sum()) < 20:
        return None
    count, off = count[use], off[use]
    total = int(count.sum())
    return 100 * int(np.abs(off * total - count * off.sum(0)).sum()) // (3 * total * total)


def standing(values: dict[int, int]) -> int:
    return max(values[0], *((values[0] + 2 * values[side]) // 3 for side in (-15, 15)))


def best_turn(values: dict[int, int]) -> int:
    best = max(TURNS, key=lambda turn: (values[turn], -abs(turn), turn))
    if best in (TURNS[0], TURNS[-1]) or values[best] < LEAST or values[best] - standing(values) < GAIN:
        return 0
    if any(values[best] - values[turn] <= ALIKE for turn in TURNS if abs(turn - best) >= 30):
        return 0
    left, right = values[best - 15], values[best + 15]
    bend = 2 * (2 * values[best] - left - right)
    steps = (6 * abs(right - left) + bend) // (2 * bend) if bend > 0 else 0
    turn = best + STEP * (steps if right > left else -steps)
    return turn if SMALLEST <= abs(turn) <= LARGEST else 0


def level(source: str) -> str | None:
    if photo_lean.leaned(source, 0) is None:
        return None
    start, end = source.rfind(_SIZE) + len(_SIZE), source.rfind(_BAKE)
    return source[:start] + source[end:]


def turned(source: str, angle: int) -> str:
    start = source.rfind(_SIZE) + len(_SIZE)
    return source[:start] + f"  root.rotation.y = {angle} * Math.PI / 180;\n" + source[start:]


def needed(photo: bytes, source: str, heights: Sequence[Decimal], draw: Draw) -> int:
    height, flat = camera_height(heights), level(source)
    if height is None or flat is None:
        return 0
    found = photo_outline(photo)
    if found is None:
        return 0
    target, colours = found

    def look(tile: tuple[np.ndarray, np.ndarray]) -> tuple[int, int | None]:
        value, ix, iy = laid(filled(tile[0]), target)
        return value, colour_gap(*tile, ix, iy, target, colours)

    def views(turns: tuple[int, ...]) -> bool:
        drawn = tiles(draw(source, turns, height), len(turns))
        for turn, tile in zip(turns, drawn or (), strict=False):
            seen[turn] = look(tile)
            if turn == 0:
                stands.append(tile[0])
        return drawn is not None

    def closer(gap: int | None) -> bool:
        return gap is not None and now is not None and 100 * gap <= COLOURS * now

    seen: dict[int, tuple[int, int | None]] = {}
    stands: list[np.ndarray] = []
    if not views(FIRST):
        return 0
    now, toward = seen[0][1], 1 if seen[30][0] > seen[-30][0] else -1
    if seen[30 * toward][0] - seen[0][0] < GAIN:
        return 0
    side, values = 0, {}
    for turns in (SIDE_OF[toward], SIDE_OF[-toward]):
        if not views(turns):
            return 0
        values = {turn: seen[turn][0] if turn in seen else 0 for turn in TURNS}
        side = best_turn(values)
        if side * toward <= 0 or not closer(seen[max(TURNS, key=lambda turn: values[turn])][1]):
            return 0
    upright = tiles(draw(flat, (0,), height), 1)
    if upright is None or not np.array_equal(upright[0][0], stands[0]):
        return 0
    last = tiles(draw(turned(source, -side), (0,), height), 1)
    if last is None:
        return 0
    value, gap = look(last[0])
    return -side if value >= LEAST and value - standing(values) >= GAIN and closer(gap) else 0
