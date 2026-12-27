from __future__ import annotations

import re

from .powfix import _KEYWORDS_BEFORE_EXPR, _operand_start, _tokens

NAMES = ("onBeforeCompile", "onBeforeRender", "onAfterRender", "onBeforeShadow", "onAfterShadow", "customProgramCacheKey")
HOOK = re.compile("|".join(NAMES), re.I | re.A)
_OPEN = {"(": ")", "[": "]", "{": "}", "?.(": ")", "?.[": "]"}
_ASSIGN = {"=", "+=", "||=", "&&=", "??="}
_HEADS = {"if", "for", "while", "with"}
_JOINS = tuple("([`/+-")


def without(source: str) -> str:
    if not HOOK.search(source):
        return source
    free = "unused"
    while free in source:
        free += "_"
    try:
        out = _taken_out(source, free)
    except Exception:
        out = source
    return HOOK.sub(lambda found: _spare(free, found[0]), out)


def _spare(free: str, hook: str) -> str:
    return free + "ABCDEF"[[name.lower() for name in NAMES].index(hook.lower())]


class _Text:

    def __init__(self, src: str) -> None:
        self.src, self.toks = src, _tokens(src)
        if self.toks is None:
            raise ValueError("cannot be scanned")
        self.words = [src[a:b] for _, a, b in self.toks]
        self.match: dict[int, int] = {}
        stack: list[int] = []
        for k, (kind, _, _) in enumerate(self.toks):
            if kind == "p" and self.words[k] in _OPEN:
                stack.append(k)
            elif kind == "p" and self.words[k] in (")", "]", "}"):
                o = stack.pop()
                if _OPEN[self.words[o]] != self.words[k]:
                    raise ValueError("brackets do not match")
                self.match[o], self.match[k] = k, o
        if stack:
            raise ValueError("brackets do not match")

    def word(self, k: int) -> str:
        return self.words[k] if 0 <= k < len(self.words) else ""

    def kind(self, k: int) -> str:
        return self.toks[k][0] if 0 <= k < len(self.toks) else ""

    def new_line(self, k: int) -> bool:
        return 0 < k < len(self.toks) and "\n" in self.src[self.toks[k - 1][2]:self.toks[k][1]]

    def ends(self, k: int) -> bool:
        return self.kind(k) in ("num", "str", "tmpl", "re") or self.kind(k) == "word" and self.word(k) not in _KEYWORDS_BEFORE_EXPR or self.word(k) in (")", "]", "}", "++", "--")

    def value_end(self, k: int) -> int:
        j = k + (self.word(k) == "async")
        head = self.match[j] if self.word(j) == "(" else j
        if self.word(head + 1) == "=>" and self.word(head + 2) == "{":
            return self.match[head + 2] + 1
        j, choices = k, 0
        while j < len(self.toks):
            t = self.word(j)
            if self.kind(j) == "p":
                if t in (";", ",", ")", "]", "}") or t == ":" and not choices:
                    return j
                choices += (t == "?") - (t == ":")
            if j > k and self.new_line(j) and self.ends(j - 1) and (
                    self.kind(j) in ("word", "num", "str", "re") and t not in ("in", "instanceof") or t in ("{", "!", "~", "++", "--")
                    or t.startswith(_JOINS) and self.word(j - 1) == "}" and self.word(self.match[j - 1] - 1) == "=>"):
                return j
            if self.kind(j) == "word" and t == "function":
                while self.word(j) != "(":
                    j += 1
                j = self.match[self.match[j] + 1] + 1
            else:
                j = self.match[j] + 1 if self.kind(j) == "p" and t in _OPEN else j + 1
        return j

    def chain_end(self, k: int) -> int:
        k += 1
        while self.kind(k) == "p" and self.word(k) in (".", "?.", "(", "[", "?.(", "?.["):
            k = k + 2 if self.word(k) in (".", "?.") else self.match[k] + 1
        return k

    def around(self, k: int) -> int:
        j = k - 1
        while j >= 0:
            if self.kind(j) == "p" and self.word(j) in (")", "]", "}"):
                j = self.match[j]
            elif self.kind(j) == "p" and self.word(j) in _OPEN:
                return j
            j -= 1
        return -1

    def statement(self, k: int, end: int) -> str:
        if not (end >= len(self.toks) or self.word(end) in (";", "}") or self.new_line(end)):
            return ""
        before = self.word(k - 1)
        if k == 0 or self.kind(k - 1) == "p" and before in (";", "{", "}"):
            return "whole"
        if before in ("else", "do") or before == ")" and self.word(self.match[k - 1] - 1) in _HEADS and self.word(self.match[k - 1] - 2) not in (".", "?."):
            return "only"
        return "whole" if self.new_line(k) and self.ends(k - 1) else ""

    def cut(self, a: int, b: int, new: str = "") -> str:
        line, end = self.src.rfind("\n", 0, a) + 1, self.src.find("\n", b)
        end = len(self.src) if end < 0 else end
        if not new and not self.src[line:a].strip() and re.fullmatch(r"[ \t\r]*(?://[^\n]*)?", self.src[b:end]):
            return self.src[:line] + self.src[end + 1:]
        return self.src[:a] + new + self.src[b:]

    def expression_out(self, first: int, end: int, stays: str = "") -> str:
        way = self.statement(first, end)
        a, b = self.toks[first][1], self.toks[end if way and self.word(end) == ";" else end - 1][2]
        if way:
            before, after = self.word(first - 1), self.word(end + (self.word(end) == ";"))
            joins = before not in ("", ";", "{", "}") or before == "}" and after.startswith(_JOINS)
            return self.cut(a, b, f"{stays};" if stays else "{}" if way == "only" else ";" if joins else "")
        return self.cut(a, b, (f"({stays}, void 0)" if stays else "void 0") + ";" * (self.new_line(end) and self.word(end).startswith(_JOINS)))


def _member(t: _Text, k: int, given: set[str]) -> str | None:
    brace = t.around(k)
    if brace < 0 or t.word(brace) != "{":
        return None
    j = brace - 1
    while t.kind(j) == "word" and t.word(j) != "class" or t.word(j) == ".":
        j -= 1
    own, first = t.word(j) == "class", k
    while first - 1 > brace and t.word(first - 1) in ("async", "get", "set", "static", "*"):
        first -= 1
    before, after, close = t.word(first - 1), t.word(k + 1), t.match[brace]
    if own:
        if not (first - 1 == brace or before in (";", "}") or t.new_line(first)):
            return None
    else:
        outer = t.around(brace)
        taken = t.word(close + 1) in ("=", "of", "in") or t.word(brace - 1) in ("const", "let", "var")
        if outer >= 0 and t.word(outer) == "(":
            taken = taken or t.word(t.match[outer] + 1) in ("=>", "{") or "function" in (t.word(outer - 1), t.word(outer - 2))
        block = t.word(brace - 1) in (")", "=>", ";", "{", "}")
        if taken or block or not (first - 1 == brace or before == ","):
            return None
    if after == "(" and t.word(t.match[k + 1] + 1) == "{":
        end = t.match[t.match[k + 1] + 1] + 1
    elif after == ("=" if own else ":"):
        end = t.value_end(k + 2)
        if end == k + 3 and t.kind(k + 2) == "word":
            given.add(t.word(k + 2))
    elif not own and after in (",", "}"):
        end = k + 1
    else:
        return None
    a, b = t.toks[first][1], t.toks[end - 1][2]
    if t.word(end) == (";" if own else ","):
        b = t.toks[end][2]
    elif not own and before == ",":
        a = t.toks[first - 1][1]
    return t.cut(a, b)


def _taken_out(src: str, free: str) -> str:
    given = {_spare(free, name) for name in NAMES}
    while True:
        t = _Text(src)
        k = next((k for k in range(len(t.toks) - 1, -1, -1) if t.kind(k) == "word" and t.word(k) in NAMES or t.kind(k) == "str" and t.word(k)[1:-1] in NAMES), None)
        if k is None:
            break
        made, last = None, k + (t.kind(k) == "str")
        if t.word(k - 1) in (".", "?.") or t.kind(k) == "str" and t.word(k - 1) in ("[", "?.[") and t.word(k + 1) == "]" and t.ends(k - 2):
            first, sign = _operand_start(t.toks, src, k - 2), t.chain_end(last)
            if first is None:
                raise ValueError("no object before the dot")
            first -= t.word(first - 1) == "new"
            acts = any(t.word(j) in ("(", "?.(", "=", "++", "--", "new") for j in range(first, k - 1))
            stays = src[t.toks[first][1]:t.toks[k - 2][2]] if acts else ""
            if t.kind(sign) == "p" and t.word(sign) in _ASSIGN:
                end = t.value_end(sign + 1)
                if end == sign + 2 and t.kind(sign + 1) == "word":
                    given.add(t.word(sign + 1))
                made = t.expression_out(first, end, stays)
            elif t.word(first - 1) == "delete" and t.statement(first - 1, sign) or sign > last + 1 and t.statement(first, sign):
                made = t.expression_out(first - (t.word(first - 1) == "delete"), sign, stays)
            elif t.word(last + 1) in (".", "(", "["):
                a, b = t.toks[last + 1][1:]
                src = src[:a] + {".": "?.", "(": "?.(", "[": "?.["}[t.word(last + 1)] + src[b:]
        else:
            made = _member(t, k, given)
        (a, b), name = t.toks[k][1:], t.word(k).strip("'\"")
        src = made if made is not None else src[:a] + src[a:b].replace(name, _spare(free, name)) + src[b:]
    for name in sorted(given):
        src = _without_function(src, name)
    _Text(src)
    return src


def _without_function(src: str, name: str) -> str:
    t = _Text(src)
    spots = [k for k in range(len(t.toks)) if t.kind(k) == "word" and t.word(k) == name and t.word(k - 1) not in (".", "?.")]
    k = spots[0] if len(spots) == 1 else 0
    if k and t.word(k - 1) == "function" and t.word(k + 1) == "(":
        end = t.match[t.match[k + 1] + 1] + 1
    elif k and t.word(k - 1) in ("const", "let", "var") and t.word(k + 1) == "=":
        first = k + 2 + (t.word(k + 2) == "async")
        end = t.value_end(k + 2)
        if t.word(first) != "function" and t.word((t.match[first] if t.word(first) == "(" else first) + 1) != "=>":
            return src
    else:
        return src
    return t.expression_out(k - 1, end) if t.statement(k - 1, end) == "whole" else src
