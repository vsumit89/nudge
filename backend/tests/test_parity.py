"""The Python ports must agree with packages/shared, which the dashboard and extension use."""

import json
import subprocess
from pathlib import Path

import pytest

from app.harness import PROVIDERS
from app.run_states import ACTIVE, ALLOWED_TRANSITIONS
from app.tokens import parse_tokens

ROOT = Path(__file__).resolve().parents[2]
SHARED = ROOT / "packages/shared"

EDGE_JSON = json.dumps(
    {
        "a": {"$value": "{b}"}, "b": {"$value": "{a}"}, "gap": {"x": 4, "y": 1.5, "z": True}, "list": ["#fff", None],
        "shadow": {"$value": {"x": "1px", "c": "é"}}, "old": {"value": "8px", "type": "dimension"},
        "text": {"primary": "#111", "lg": "17px"}, "hero": "linear-gradient(red, blue)", "pad": {"$value": "1px", "$type": "spacing"},
        "chip": {"$value": "2px", "$type": "borderRadius"}, "odd": {"$value": "clamp(1rem, 2vw, 2rem)", "$type": "fontSize"},
        "missing": "{nope}", "font": {"family": "Inter", "size": "14px"},
    }
)
EDGE_CSS = ":root{ /* --no: 1px; */ --a: var(--b); --b: #fff; --c: var(--zz); --fs-1: 1rem; --gap-1: calc(1px + 2px); }"


@pytest.fixture(scope="module")
def ts():
    samples = [
        ["json", (SHARED / "samples/sample.tokens.json").read_text()],
        ["css", (SHARED / "samples/sample.tokens.css").read_text()],
        ["json", (SHARED / "tokens/nudge.tokens.json").read_text()],
        ["css", (SHARED / "tokens/nudge.tokens.css").read_text()],
        ["json", EDGE_JSON],
        ["css", EDGE_CSS],
    ]
    script = f"""
    import * as s from {json.dumps(str(SHARED / "src/index.ts"))};
    const samples = {json.dumps(samples)};
    const names = {json.dumps(list(ALLOWED_TRANSITIONS))};
    console.log(JSON.stringify({{
      tokens: samples.map(([k, t]) => s.parseTokens(t, k)),
      transitions: Object.fromEntries(names.map((a) => [a, names.filter((b) => s.canTransitionRun(a, b)).sort()])),
      active: [...s.ACTIVE_RUN_STATUSES].sort(),
      providers: s.HARNESS_PROVIDERS,
    }}));
    """
    out = subprocess.run(
        ["npx", "tsx", "--input-type=module", "-e", script],
        cwd=ROOT, capture_output=True, text=True, timeout=60, check=False,
    )
    assert out.returncode == 0, out.stderr
    return samples, json.loads(out.stdout)


def test_tokens(ts):
    samples, js = ts
    for (kind, text), expected in zip(samples, js["tokens"], strict=True):
        assert parse_tokens(text, kind) == expected


def test_run_states(ts):
    _, js = ts
    assert {k: sorted(v) for k, v in ALLOWED_TRANSITIONS.items()} == js["transitions"]
    assert sorted(ACTIVE) == js["active"]


def test_providers(ts):
    assert PROVIDERS == ts[1]["providers"]
