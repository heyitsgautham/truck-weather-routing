"""Calls the real Valhalla and Open-Meteo services.

Run with RUN_LIVE=1.

A run spends about 200 of the shared 10,000 daily Open-Meteo calls, so run it sparingly.
"""

import math
import os
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from django.core.cache import cache
from django.test import Client

from trips.domain.alternates import differs_from_all
from trips.domain.geo import LatLon, haversine_mi
from trips.domain.path import RoutePath
from trips.providers.base import NoRouteError
from trips.providers.open_meteo import fetch_hourly
from trips.providers.valhalla import fetch_routes

pytestmark = [
    pytest.mark.live,
    pytest.mark.skipif(os.environ.get("RUN_LIVE") != "1", reason="set RUN_LIVE=1 to run"),
]

DALLAS = LatLon(32.7767, -96.7970)
OKLAHOMA_CITY = LatLon(35.4676, -97.5164)
HOUSTON = LatLon(29.7604, -95.3698)
LEVELS = {"low", "moderate", "high", "severe", "no_travel"}


@pytest.fixture(autouse=True)
def empty_cache() -> Iterator[None]:
    cache.clear()
    yield
    cache.clear()


def test_valhalla_returns_drivable_truck_routes() -> None:
    routes = fetch_routes(DALLAS, OKLAHOMA_CITY, gross_weight_lb=77_000).routes
    assert 1 <= len(routes) <= 3
    for route in routes:
        path = RoutePath.from_shape(route.points, route.maneuvers)
        assert haversine_mi(path.points[0], DALLAS) < 1
        assert haversine_mi(path.points[-1], OKLAHOMA_CITY) < 1
        assert 190 < path.length_mi < 300
        assert 3 * 3600 < path.drive_s < 6 * 3600


def test_valhalla_fills_in_distinct_detours_when_its_alternates_run_short() -> None:
    # Valhalla finds a single truck route from Dallas to Houston.
    search = fetch_routes(DALLAS, HOUSTON, gross_weight_lb=77_000)
    assert search.complete
    routes = search.routes
    paths = [RoutePath.from_shape(route.points, route.maneuvers) for route in routes]
    assert len(paths) == 3
    for i, path in enumerate(paths):
        assert haversine_mi(path.points[0], DALLAS) < 1
        assert haversine_mi(path.points[-1], HOUSTON) < 1
        assert differs_from_all(path, paths[:i])


def test_valhalla_has_no_route_into_the_ocean() -> None:
    with pytest.raises(NoRouteError):
        fetch_routes(LatLon(35.2, -75.7), LatLon(35.0, -72.0), gross_weight_lb=77_000)


def test_open_meteo_returns_48_hours_from_the_requested_start() -> None:
    start = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    forecast = fetch_hourly([DALLAS, OKLAHOMA_CITY], start, start + timedelta(hours=48))
    assert set(forecast) == {DALLAS, OKLAHOMA_CITY}
    for series in forecast.values():
        assert series.start == start
        for values in (series.wind_mph, series.rain_in_per_hr, series.snow_in_per_hr):
            assert len(values) == 49
            assert all(math.isfinite(v) and v >= 0 for v in values)


def test_planning_a_real_trip_returns_a_complete_plan(client: Client) -> None:
    departure = datetime.now(UTC) + timedelta(hours=1)
    response = client.post(
        "/api/trips/plan",
        {
            "origin": {"lat": DALLAS.lat, "lon": DALLAS.lon},
            "destination": {"lat": OKLAHOMA_CITY.lat, "lon": OKLAHOMA_CITY.lon},
            "departure_at": departure.isoformat(),
            "load_weight_lb": 42_000,
            "sample_interval_mi": 25,
        },
        content_type="application/json",
    )
    assert response.status_code == 200, response.content
    body = response.json()

    assert body["recommendation"]["route_id"] in {route["id"] for route in body["routes"]}
    for route in body["routes"]:
        assert route["checkpoints"][0]["mile"] == 0
        assert route["checkpoints"][-1]["mile"] == pytest.approx(route["distance_mi"])
        assert {c["risk"]["level"] for c in route["checkpoints"]} <= LEVELS
        assert len(route["positions_by_hour"]) == 49
    assert 0 < len(body["heatmap"]["nodes"]) <= 200
    assert all(len(node["levels"]) == 49 for node in body["heatmap"]["nodes"])
