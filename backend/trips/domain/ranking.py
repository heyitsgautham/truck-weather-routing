import math
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from enum import StrEnum
from itertools import pairwise

from trips.domain.risk import RiskLevel


def whole_miles(miles: float) -> int:
    """Rounds half up, like the UI's Math.round, but never rounds any exposure down to 0.

    Python's round() rounds half to even, so 10.5 would show as 11 but compare as 10.
    A No Travel destination can cover 0.2 mi, and it must still show and rank as exposure.
    """
    return max(1, math.floor(miles + 0.5)) if miles > 0 else 0


def whole_minutes(seconds: float) -> int:
    """Rounds half up, like the UI's formatDuration."""
    return math.floor(seconds / 60 + 0.5)


def risk_to_one_decimal(risk: float) -> float:
    return math.floor(risk * 10 + 0.5) / 10


def miles_by_level(
    checkpoint_miles: Sequence[float], levels: Sequence[RiskLevel], length_mi: float
) -> dict[RiskLevel, float]:
    """Each checkpoint covers half the gap to each neighbour, so the miles add up to the length."""
    edges = [0.0, *((a + b) / 2 for a, b in pairwise(checkpoint_miles)), length_mi]
    totals = dict.fromkeys(RiskLevel, 0.0)
    for level, (start, end) in zip(levels, pairwise(edges), strict=True):
        totals[level] += end - start
    return totals


@dataclass(frozen=True, slots=True)
class RouteRisk:
    route_id: str
    miles_by_level: Mapping[RiskLevel, float]
    total_s: float

    @property
    def average_risk(self) -> float:
        """Distance-weighted mean level, 0 Low to 4 No Travel."""
        weighted = sum(level * miles for level, miles in self.miles_by_level.items())
        return weighted / sum(self.miles_by_level.values())


class DecidingFactor(StrEnum):
    ONLY_ROUTE = "only_route"
    NO_TRAVEL_MILES = "no_travel_miles"
    SEVERE_MILES = "severe_miles"
    HIGH_MILES = "high_miles"
    AVERAGE_RISK = "average_risk"
    TRAVEL_TIME = "travel_time"
    TIE = "tie"


@dataclass(frozen=True, slots=True)
class Recommendation:
    route_id: str
    deciding_factor: DecidingFactor
    runner_up_id: str | None


# In priority order.
# Each compares the value the API returns, so the reason the UI shows always holds.
CRITERIA: tuple[tuple[DecidingFactor, Callable[[RouteRisk], float]], ...] = (
    (DecidingFactor.NO_TRAVEL_MILES, lambda r: whole_miles(r.miles_by_level[RiskLevel.NO_TRAVEL])),
    (DecidingFactor.SEVERE_MILES, lambda r: whole_miles(r.miles_by_level[RiskLevel.SEVERE])),
    (DecidingFactor.HIGH_MILES, lambda r: whole_miles(r.miles_by_level[RiskLevel.HIGH])),
    (DecidingFactor.AVERAGE_RISK, lambda r: risk_to_one_decimal(r.average_risk)),
    (DecidingFactor.TRAVEL_TIME, lambda r: whole_minutes(r.total_s)),
)


def recommend(routes: Sequence[RouteRisk]) -> Recommendation:
    """Picks the best route and the criterion that put it ahead of the runner-up.

    Equal routes keep their order, so the first listed wins a tie.
    """
    if not routes:
        raise ValueError("recommend needs at least one route")
    if len(routes) == 1:
        return Recommendation(routes[0].route_id, DecidingFactor.ONLY_ROUTE, runner_up_id=None)
    best, runner_up = sorted(routes, key=lambda r: [key(r) for _, key in CRITERIA])[:2]
    factor = next(
        (factor for factor, key in CRITERIA if key(best) != key(runner_up)), DecidingFactor.TIE
    )
    return Recommendation(best.route_id, factor, runner_up.route_id)
