"""
Parse a design-tokens file (JSON or CSS variables) into one flat, grouped list.
Python counterpart of packages/shared/src/parse-tokens.ts, which the dashboard
uses for its preview; tests/test_parity.py checks they agree.
"""

import json
import re

MAX_BYTES = 1_000_000


class TokenParseError(Exception):
    pass


def parse_tokens(text: str, kind: str) -> list[dict]:
    if len(text.encode()) > MAX_BYTES:
        raise TokenParseError("Token files must be under 1 MB.")
    return _parse_json(text) if kind == "json" else _parse_css(text)


def _text(value) -> str:
    """How JavaScript's String() prints a JSON scalar."""
    if isinstance(value, bool):
        return "true" if value else "false"
    if value is None:
        return "null"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def _parse_json(text: str) -> list[dict]:
    try:
        root = json.loads(text)
    except (ValueError, RecursionError):
        raise TokenParseError("That file is not valid JSON. Check for a missing comma or bracket.") from None
    out: list[dict] = []

    def add(path, value, type_):
        out.append({"name": "-".join(path), "value": value, **({"type": type_} if type_ else {})})

    def walk(node, path, type_):
        if isinstance(node, list):
            node = {str(i): v for i, v in enumerate(node)}
        if not isinstance(node, dict):
            if path:
                add(path, _text(node), type_)
            return
        own = node.get("$type") or (node.get("type") if isinstance(node.get("type"), str) else None) or type_
        if "$value" in node or ("value" in node and not isinstance(node["value"], (dict, list, type(None)))):
            v = node["$value"] if node.get("$value") is not None else node.get("value")
            compact = json.dumps(v, separators=(",", ":"), ensure_ascii=False) if isinstance(v, (dict, list)) else _text(v)
            add(path, compact, own)
            return
        for key, child in node.items():
            if not key.startswith("$") and key not in ("type", "description"):
                walk(child, [*path, key], own)

    try:
        walk(root, [], None)
    except RecursionError:
        raise TokenParseError("That JSON is nested too deeply.") from None
    if not out:
        raise TokenParseError("No tokens found in that JSON. Use $value entries or a flat name: value list.")
    return group_tokens(out)


def _parse_css(text: str) -> list[dict]:
    css = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    out = [{"name": n, "value": v.strip()} for n, v in re.findall(r"--([\w-]+)\s*:\s*([^;]+);", css, re.A)]
    if not out:
        raise TokenParseError("No CSS variables found. Expect lines like --space-3: 12px;")
    return group_tokens(out)


_JSON_ALIAS = re.compile(r"\{([^}]+)\}")
_CSS_ALIAS = re.compile(r"var\(--([\w-]+)\)")


def group_tokens(saved: list[dict]) -> list[dict]:
    """Works out each token's group, and what its alias stands for, from its name, value and type."""
    raw = [{k: t[k] for k in ("name", "value", "type") if t.get(k)} for t in saved]
    by_path = {t["name"].replace("-", "."): t for t in raw}
    by_name = {t["name"]: t for t in raw}

    def resolve(value: str) -> str:
        for _ in range(10):
            if m := _JSON_ALIAS.fullmatch(value):
                target = by_path.get(m[1])
            elif m := _CSS_ALIAS.fullmatch(value):
                target = by_name.get(m[1])
            else:
                target = None
            if target is None:
                break
            value = target["value"]
        return value

    result = []
    for t in raw:
        resolved = resolve(t["value"])
        alias = _JSON_ALIAS.fullmatch(t["value"]) or _CSS_ALIAS.fullmatch(t["value"])
        token = {**t, "group": _guess_group(t["name"], t.get("type", ""), resolved)}
        if alias:
            token |= {"aliasOf": alias[1], "resolved": resolved}
            if _JSON_ALIAS.fullmatch(resolved) or _CSS_ALIAS.fullmatch(resolved):
                token |= {"group": "other", "unresolved": True}
        result.append(token)
    return result


# $type values that settle the group: the W3C names, and the ones Tokens Studio exports.
_TYPE_GROUPS = {
    "color": "color", "gradient": "gradient", "shadow": "shadow", "boxshadow": "shadow", "spacing": "space",
    "borderradius": "radius", "fontsize": "font", "fontsizes": "font", "fontfamily": "other", "fontweight": "other",
    "other": "other",
}


def _guess_group(name: str, type_: str, value: str) -> str:
    n, t, v = name.lower(), type_.lower(), value.strip().lower()
    if t in _TYPE_GROUPS:
        return _TYPE_GROUPS[t]
    is_dimension = re.fullmatch(r"-?[\d.]+(px|rem|em)", v) is not None
    is_color = re.match(r"#|rgb|hsl", v) is not None
    if re.match(r"[a-z-]*gradient\(", v):
        return "gradient"
    if re.search(r"family|weight", n):
        return "other"
    if re.search(r"(^|[-.])(color|colour|bg|fg)([-.]|$)", n):
        return "color"
    if re.search(r"(^|[-.])(text|font|fs)([-.]|$)", n):
        return "font" if is_dimension else "color" if is_color else "other"
    if re.search(r"shadow|elevation", n):
        return "shadow"
    if re.search(r"radius|rounded|corner", n):
        return "radius"
    if re.search(r"(^|[-.])(space|spacing|gap|gutter|inset)([-.]|$)", n):
        return "space" if is_dimension else "other"
    return "color" if is_color else "other"
