from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import TYPE_CHECKING, Protocol

from trips.domain.geo import LatLon
from trips.domain.path import Maneuver

if TYPE_CHECKING:
    from trips.domain.weather import HourlySeries


class ProviderError(Exception):
    """A third-party service could not answer. The message is safe to show to the user."""


class NoRouteError(ProviderError):
    pass


class ProviderUnavailableError(ProviderError):
    pass


class RateLimitedError(ProviderError):
    pass


@dataclass(frozen=True, slots=True)
class ProviderRoute:
    points: tuple[LatLon, ...]
    maneuvers: tuple[Maneuver, ...]


@dataclass(frozen=True, slots=True)
class RouteSearch:
    """Routes, best first.

    complete is False when an outage cut the search for alternates short, so more may exist.
    """

    routes: tuple[ProviderRoute, ...]
    complete: bool


class RouteProvider(Protocol):
    def __call__(
        self, origin: LatLon, destination: LatLon, gross_weight_lb: int
    ) -> RouteSearch: ...


class ForecastProvider(Protocol):
    """Hourly series for each point, covering start to end inclusive, both on the hour in UTC."""

    def __call__(
        self, points: Sequence[LatLon], start: datetime, end: datetime
    ) -> Mapping[LatLon, "HourlySeries"]: ...
