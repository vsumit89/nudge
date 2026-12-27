"""Which worker runs a provider. A new one is its own file plus a line in READY."""

from app.agent.worker import NudgeAgent
from app.connection_test import ConnectionTestHarness
from app.harness import PROVIDERS, AgentHarness, PlannedHarness, SimulatedHarness

READY: dict[str, AgentHarness] = {w.id: w for w in (SimulatedHarness(), ConnectionTestHarness(), NudgeAgent())}


def harness_for(provider: str) -> AgentHarness:
    if provider in READY:
        return READY[provider]
    meta = next(p for p in PROVIDERS if p["id"] == provider)
    return PlannedHarness(meta["id"], meta["name"])
