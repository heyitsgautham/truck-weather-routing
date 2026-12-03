"""Truck routes from the public Valhalla server that FOSSGIS runs on OpenStreetMap data."""

import logging
import math
from concurrent.futures import ThreadPoolExecutor
from itertools import pairwise
from typing import Any

import niquests
import polyline
from django.core.cache import cache

from trips.domain.alternates import differs_from_all, via_points
from trips.domain.geo import LatLon
from trips.domain.path import Maneuver, RoutePath
from trips.providers.base import (
    NoRouteError,
    ProviderRoute,
    ProviderUnavailableError,
    RouteSearch,
)

logger = logging.getLogger(__name__)

URL = "https://valhalla1.openstreetmap.de/route"
TIMEOUT_S = 30
LB_PER_METRIC_TON = 2204.62
ALTERNATES = 2
UNAVAILABLE = "Routing service unavailable. Try again."
NO_ROUTE = "No truck route connects these places."

# Valhalla error codes, sent with a 400, that mean there is no route to offer.
NO_ROUTE_ERRORS = {
    154: "Origin and destination must be within 930 miles of each other in a straight line.",
    170: NO_ROUTE,  # the places are in road networks that don't connect
    171: NO_ROUTE,  # no road near one of the places
    442: NO_ROUTE,  # no path found
}


def fetch_routes(origin: LatLon, destination: LatLon, gross_weight_lb: int) -> RouteSearch:
    """The best truck route, then up to two others.

    Valhalla's own alternates come next.
    When it finds fewer than two, routes through a point to each side of the trip fill the gap.
    """
    origin, destination = _round(origin), _round(destination)
    places = f"{origin.lat},{origin.lon}:{destination.lat},{destination.lon}"
    key = f"valhalla:{places}:{gross_weight_lb}"
    search: RouteSearch | None = cache.get(key)
    if search is None:
        locations = [_place(origin), _place(destination)]
        routes = parse_routes(_post(_body(locations, gross_weight_lb, ALTERNATES)))
        complete = True
        if len(routes) <= ALTERNATES:
            detours, complete = _detours(origin, destination, gross_weight_lb)
            routes = _add_distinct(routes, detours)
        search = RouteSearch(routes=tuple(routes), complete=complete)
        if complete:
            # A search an outage cut short is not cached, so planning again retries it.
            cache.set(key, search)
    return search


def _round(point: LatLon) -> LatLon:
    """About 10 m, so the cache key and the request name the same place."""
    return LatLon(lat=round(point.lat, 4), lon=round(point.lon, 4))


def _place(point: LatLon) -> dict[str, Any]:
    return {"lat": point.lat, "lon": point.lon}


def _body(locations: list[dict[str, Any]], gross_weight_lb: int, alternates: int) -> dict[str, Any]:
    return {
        "locations": locations,
        "costing": "truck",
        "costing_options": {"truck": {"weight": round(gross_weight_lb / LB_PER_METRIC_TON, 2)}},
        "alternates": alternates,
        "units": "miles",
        "directions_type": "maneuvers",
    }


def _post(body: dict[str, Any]) -> Any:
    # Valhalla has no official Python client for its HTTP API, so this calls it directly.
    try:
        return _read(niquests.post(URL, json=body, timeout=TIMEOUT_S))
    except niquests.RequestException as exc:
        raise ProviderUnavailableError(UNAVAILABLE) from exc


def _read(response: niquests.Response) -> Any:
    if response.status_code == 400:
        error = response.json()
        if isinstance(error, dict) and error.get("error_code") in NO_ROUTE_ERRORS:
            raise NoRouteError(NO_ROUTE_ERRORS[error["error_code"]])
    response.raise_for_status()
    return response.json()


def _detours(
    origin: LatLon, destination: LatLon, gross_weight_lb: int
) -> tuple[list[ProviderRoute], bool]:
    """Routes through a point to each side of the trip, requested in parallel, and whether
    Valhalla answered every request.

    A through location keeps the trip one leg.
    A side Valhalla can't route, such as a point out at sea, is left out.
    Plain requests on threads, because Vercel's Python runtime wraps urllib3 and reads a status
    that niquests' multiplexed responses don't have yet.
    """
    bodies = [
        _body(
            [_place(origin), {**_place(via), "type": "through"}, _place(destination)],
            gross_weight_lb,
            alternates=0,
        )
        for via in via_points(origin, destination)
    ]
    with ThreadPoolExecutor(max_workers=len(bodies)) as pool:
        results = list(pool.map(_detour, bodies))
    routes = [route for found, _ in results for route in found]
    return routes, all(answered for _, answered in results)


def _detour(body: dict[str, Any]) -> tuple[list[ProviderRoute], bool]:
    try:
        return parse_routes(_post(body)), True
    except NoRouteError:
        return [], True
    except ProviderUnavailableError:
        logger.warning("a detour request got no answer", exc_info=True)
        return [], False


def _add_distinct(routes: list[ProviderRoute], detours: list[ProviderRoute]) -> list[ProviderRoute]:
    """Adds the fastest detours that differ from every route kept, up to 1 + ALTERNATES routes."""
    kept = [RoutePath.from_shape(route.points, route.maneuvers) for route in routes]
    candidates = [(RoutePath.from_shape(d.points, d.maneuvers), d) for d in detours]
    result = list(routes)
    for path, detour in sorted(candidates, key=lambda candidate: candidate[0].drive_s):
        if len(result) > ALTERNATES:
            break
        if differs_from_all(path, kept):
            kept.append(path)
            result.append(detour)
    return result


def parse_routes(body: Any) -> list[ProviderRoute]:
    try:
        trips = [body["trip"], *(alternate["trip"] for alternate in body.get("alternates", []))]
        return [_parse_trip(trip) for trip in trips]
    except (AttributeError, KeyError, IndexError, TypeError, ValueError) as exc:
        raise ProviderUnavailableError(UNAVAILABLE) from exc


def _parse_trip(trip: Any) -> ProviderRoute:
    (leg,) = trip["legs"]
    points = tuple(LatLon(lat=lat, lon=lon) for lat, lon in polyline.decode(leg["shape"], 6))
    maneuvers = tuple(
        Maneuver(
            begin_index=int(m["begin_shape_index"]),
            end_index=int(m["end_shape_index"]),
            time_s=float(m["time"]),
        )
        for m in leg["maneuvers"]
    )
    if not _cover_shape(maneuvers, len(points)):
        raise ValueError("maneuvers do not run back to back from the first point to the last")
    return ProviderRoute(points=points, maneuvers=maneuvers)


def _cover_shape(maneuvers: tuple[Maneuver, ...], point_count: int) -> bool:
    return (
        point_count >= 2
        and len(maneuvers) > 0
        and maneuvers[0].begin_index == 0
        and maneuvers[-1].end_index == point_count - 1
        and all(a.end_index == b.begin_index for a, b in pairwise(maneuvers))
        and all(m.begin_index <= m.end_index and 0 <= m.time_s < math.inf for m in maneuvers)
    )
