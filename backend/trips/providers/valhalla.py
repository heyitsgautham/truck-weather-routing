"""Truck routes from the public Valhalla server that FOSSGIS runs on OpenStreetMap data."""

from itertools import pairwise
from typing import Any

import niquests
import polyline
from django.core.cache import cache

from trips.domain.geo import LatLon
from trips.domain.path import Maneuver
from trips.providers.base import NoRouteError, ProviderRoute, ProviderUnavailableError

URL = "https://valhalla1.openstreetmap.de/route"
TIMEOUT_S = 30
LB_PER_METRIC_TON = 2204.62
UNAVAILABLE = "Routing service unavailable. Try again."
NO_ROUTE = "No truck route connects these places."

# Valhalla error codes, sent with a 400, that mean there is no route to offer.
NO_ROUTE_ERRORS = {
    154: "Origin and destination must be within 930 miles of each other in a straight line.",
    170: NO_ROUTE,  # the places are in road networks that don't connect
    171: NO_ROUTE,  # no road near one of the places
    442: NO_ROUTE,  # no path found
}


def fetch_routes(origin: LatLon, destination: LatLon, gross_weight_lb: int) -> list[ProviderRoute]:
    """The best truck route and up to two alternates, best first."""
    origin, destination = _round(origin), _round(destination)
    places = f"{origin.lat},{origin.lon}:{destination.lat},{destination.lon}"
    key = f"valhalla:{places}:{gross_weight_lb}"
    routes: list[ProviderRoute] | None = cache.get(key)
    if routes is None:
        routes = _parse(_post(origin, destination, gross_weight_lb))
        cache.set(key, routes)
    return routes


def _round(point: LatLon) -> LatLon:
    """About 10 m, so the cache key and the request name the same place."""
    return LatLon(lat=round(point.lat, 4), lon=round(point.lon, 4))


def _post(origin: LatLon, destination: LatLon, gross_weight_lb: int) -> Any:
    # Valhalla has no official Python client for its HTTP API, so this calls it directly.
    body = {
        "locations": [
            {"lat": origin.lat, "lon": origin.lon},
            {"lat": destination.lat, "lon": destination.lon},
        ],
        "costing": "truck",
        "costing_options": {"truck": {"weight": round(gross_weight_lb / LB_PER_METRIC_TON, 2)}},
        "alternates": 2,
        "units": "miles",
        "directions_type": "maneuvers",
    }
    try:
        response = niquests.post(URL, json=body, timeout=TIMEOUT_S)
        if response.status_code == 400:
            error = response.json()
            if isinstance(error, dict) and error.get("error_code") in NO_ROUTE_ERRORS:
                raise NoRouteError(NO_ROUTE_ERRORS[error["error_code"]])
        response.raise_for_status()
        return response.json()
    except niquests.RequestException as exc:
        raise ProviderUnavailableError(UNAVAILABLE) from exc


def _parse(body: Any) -> list[ProviderRoute]:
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
        and all(m.begin_index <= m.end_index and m.time_s >= 0 for m in maneuvers)
    )
