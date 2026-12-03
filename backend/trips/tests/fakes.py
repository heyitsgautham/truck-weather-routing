"""Deterministic stand-ins for the routing and forecast providers, selected through settings."""

import math
from collections.abc import Mapping, Sequence
from datetime import datetime, timedelta
from itertools import pairwise

from trips.domain.geo import LatLon, haversine_mi
from trips.domain.path import Maneuver
from trips.domain.weather import HourlySeries
from trips.providers.base import (
    NoRouteError,
    ProviderRoute,
    ProviderUnavailableError,
    RateLimitedError,
    RouteSearch,
)

SPEED_MPH = 55.0
STORM_WEST_OF_LON = -97.0
STEPS = 100


def _bowed_route(origin: LatLon, destination: LatLon, bow_deg: float) -> ProviderRoute:
    points = tuple(
        LatLon(
            lat=origin.lat + (destination.lat - origin.lat) * t,
            lon=origin.lon + (destination.lon - origin.lon) * t + bow_deg * math.sin(math.pi * t),
        )
        for t in (i / STEPS for i in range(STEPS + 1))
    )
    length_mi = sum(haversine_mi(a, b) for a, b in pairwise(points))
    maneuver = Maneuver(begin_index=0, end_index=STEPS, time_s=length_mi / SPEED_MPH * 3600)
    return ProviderRoute(points=points, maneuvers=(maneuver,))


def fetch_routes(origin: LatLon, destination: LatLon, gross_weight_lb: int) -> RouteSearch:
    routes = (
        _bowed_route(origin, destination, 0.0),
        _bowed_route(origin, destination, -0.6),
        _bowed_route(origin, destination, 0.6),
    )
    return RouteSearch(routes=routes, complete=True)


def fetch_routes_cut_short(
    origin: LatLon, destination: LatLon, gross_weight_lb: int
) -> RouteSearch:
    """The best route came back, then the requests for alternates got no answer."""
    return RouteSearch(routes=(_bowed_route(origin, destination, 0.0),), complete=False)


def fetch_no_route(origin: LatLon, destination: LatLon, gross_weight_lb: int) -> RouteSearch:
    raise NoRouteError("No truck route between these places.")


def fetch_routing_down(origin: LatLon, destination: LatLon, gross_weight_lb: int) -> RouteSearch:
    raise ProviderUnavailableError("Routing service unavailable.")


def _constant(start: datetime, end: datetime, wind_mph: float) -> HourlySeries:
    count = int((end - start) / timedelta(hours=1)) + 1
    return HourlySeries(
        start=start,
        wind_mph=(wind_mph,) * count,
        rain_in_per_hr=(0.0,) * count,
        snow_in_per_hr=(0.0,) * count,
    )


def fetch_calm(
    points: Sequence[LatLon], start: datetime, end: datetime
) -> Mapping[LatLon, HourlySeries]:
    return {p: _constant(start, end, 5.0) for p in points}


def fetch_storm_west(
    points: Sequence[LatLon], start: datetime, end: datetime
) -> Mapping[LatLon, HourlySeries]:
    """40 mph wind west of a meridian: Severe for loads over 40,000 lb, High otherwise."""
    return {p: _constant(start, end, 40.0 if p.lon < STORM_WEST_OF_LON else 5.0) for p in points}


def fetch_gale_everywhere(
    points: Sequence[LatLon], start: datetime, end: datetime
) -> Mapping[LatLon, HourlySeries]:
    return {p: _constant(start, end, 60.0) for p in points}


def fetch_rate_limited(
    points: Sequence[LatLon], start: datetime, end: datetime
) -> Mapping[LatLon, HourlySeries]:
    raise RateLimitedError("Minutely API request limit exceeded.")


def fetch_weather_down(
    points: Sequence[LatLon], start: datetime, end: datetime
) -> Mapping[LatLon, HourlySeries]:
    raise ProviderUnavailableError("Weather service unavailable.")


def fetch_storm_cell(
    points: Sequence[LatLon], start: datetime, end: datetime
) -> Mapping[LatLon, HourlySeries]:
    """A storm cell that starts over eastern Oklahoma and drifts northeast at about 12 mph.

    Its core brings 44 mph wind and 0.6 in/hr of rain, fading to calm about 100 miles out.
    """
    hours = int((end - start) / timedelta(hours=1)) + 1
    centres = [LatLon(lat=35.2 + 0.12 * h, lon=-95.2 + 0.16 * h) for h in range(hours)]

    def series(point: LatLon) -> HourlySeries:
        nearness = [math.exp(-((haversine_mi(point, c) / 60) ** 2)) for c in centres]
        return HourlySeries(
            start=start,
            wind_mph=tuple(round(8 + 36 * n, 1) for n in nearness),
            rain_in_per_hr=tuple(round(0.6 * n, 2) for n in nearness),
            snow_in_per_hr=(0.0,) * hours,
        )

    return {p: series(p) for p in points}
