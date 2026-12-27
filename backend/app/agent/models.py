"""
The models an agent can use, and what they cost. A new model is one entry in MODELS:
any host with an OpenAI-compatible API works, as long as the model is good at calling tools.
"""

import os
from dataclasses import asdict, astuple, dataclass
from datetime import date

from app.harness import WorkerError


@dataclass(frozen=True)
class Price:
    """Per million tokens, in the currency the host charges in. Hosts send token counts, not costs."""

    currency: str
    input: float
    cached: float
    output: float
    until: date | None = None  # last day it's promised for; after that, costs are marked as estimates


@dataclass(frozen=True)
class Model:
    id: str  # what the host calls it
    base_url: str
    key_env: str  # the setting that holds its API key
    context: int
    max_output: int
    images: bool
    price: Price | None

    @property
    def key(self) -> str:
        key = os.environ.get(self.key_env, "")
        if not key:
            raise WorkerError(f"{self.key_env} isn't set. Add it to backend/.env, restart the API, then re-run.")
        return key


@dataclass(frozen=True)
class Usage:
    tokens_in: int  # includes cached
    cached: int
    tokens_out: int  # includes reasoning
    reasoning: int

    def __add__(self, other: "Usage") -> "Usage":
        return Usage(*(a + b for a, b in zip(astuple(self), astuple(other), strict=True)))

    def beyond(self, other: "Usage") -> "Usage":
        """What this has on top of `other`, never below zero."""
        return Usage(*(max(0, a - b) for a, b in zip(astuple(self), astuple(other), strict=True)))


SARVAM = {"base_url": "https://api.sarvam.ai/v2", "key_env": "SARVAM_API_KEY"}

# Prices: https://docs.sarvam.ai/api/getting-started/pricing, checked 27 December 2026.
MODELS = {
    m.id: m
    for m in (
        Model(
            "deepseekv4.1-flash-1214", **SARVAM, context=1_048_576, max_output=32_000, images=True,
            price=Price("INR", 14, 0.25, 55, until=date(2026, 12, 31)),
        ),
        Model(
            "glm5.3-flash", **SARVAM, context=1_048_576, max_output=32_000, images=True,
            price=Price("INR", 13.5, 2.5, 45),
        ),
        Model("glm5.3", **SARVAM, context=1_048_576, max_output=32_000, images=False, price=Price("INR", 126, 20, 390)),
    )
}  # fmt: skip


def get(model_id: str) -> Model:
    if model_id not in MODELS:
        raise WorkerError(f"The Nudge agent can't use “{model_id}”. Pick one of its models under Setup, then re-run.")
    return MODELS[model_id]


def cost(model: Model, usage: Usage, today: date | None = None) -> tuple[dict | None, float | None]:
    """(the price used, cost in that price's currency). None is unknown, which isn't the same as free."""
    price = model.price
    if price is None:
        return None, None
    fresh = usage.tokens_in - usage.cached
    amount = (fresh * price.input + usage.cached * price.cached + usage.tokens_out * price.output) / 1_000_000
    used = asdict(price) | {
        "until": price.until and price.until.isoformat(),
        "estimated": price.until is not None and (today or date.today()) > price.until,
    }
    return used, amount
