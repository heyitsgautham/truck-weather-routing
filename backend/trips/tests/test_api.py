from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from django.core.cache import cache
from django.test import Client

URL = "/api/trips/plan"
FAKES = "trips.tests.fakes"
HOUR = 3600.0
LEVELS = ["low", "moderate", "high", "severe", "no_travel"]

DALLAS = {"lat": 32.7767, "lon": -96.7970}
OKLAHOMA_CITY = {"lat": 35.4676, "lon": -97.5164}
CHICAGO = {"lat": 41.8781, "lon": -87.6298}


@pytest.fixture(autouse=True)
def fake_providers(settings: Any) -> Iterator[None]:
    settings.TRIPS_ROUTE_PROVIDER = f"{FAKES}.fetch_routes"
    settings.TRIPS_FORECAST_PROVIDER = f"{FAKES}.fetch_calm"
    cache.clear()
    yield
    cache.clear()


def departure(hours_from_now: float = 1) -> str:
    return (datetime.now(UTC) + timedelta(hours=hours_from_now)).isoformat()


def plan(client: Client, **overrides: Any) -> Any:
    body = {
        "origin": DALLAS,
        "destination": OKLAHOMA_CITY,
        "departure_at": departure(),
        "load_weight_lb": 42_000,
        "sample_interval_mi": 25,
        **overrides,
    }
    return client.post(URL, body, content_type="application/json")


def parse(iso: str) -> datetime:
    return datetime.fromisoformat(iso)


def test_plan_returns_three_routes_with_checkpoints_at_every_interval(client: Client) -> None:
    sent_departure = departure()
    response = plan(client, departure_at=sent_departure)
    assert response.status_code == 200, response.content
    body = response.json()

    assert [r["id"] for r in body["routes"]] == ["A", "B", "C"]
    for route in body["routes"]:
        checkpoints = route["checkpoints"]
        miles = [c["mile"] for c in checkpoints]
        assert miles[0] == 0
        assert miles[:-1] == [25 * i for i in range(len(miles) - 1)]
        assert miles[-1] == pytest.approx(route["distance_mi"], abs=0.01)

        etas = [parse(c["eta"]) for c in checkpoints]
        assert etas[0] == parse(sent_departure)
        assert etas == sorted(etas)
        assert parse(route["arrival_at"]) == etas[-1]

        for c in checkpoints:
            assert set(c["weather"]) == {"wind_mph", "rain_in_per_hr", "snow_in_per_hr"}
            assert c["risk"]["level"] in LEVELS
            assert {c["risk"][k] for k in ("wind", "rain", "snow")} <= set(LEVELS)
            assert isinstance(c["risk"]["load_escalated"], bool)

        assert set(route["miles_by_level"]) == set(LEVELS)
        assert sum(route["miles_by_level"].values()) == pytest.approx(route["distance_mi"], abs=3)
        assert route["miles_by_level"]["low"] == round(route["distance_mi"])
        assert route["average_risk"] == 0
        assert route["polyline6"]


def test_calm_weather_recommends_the_fastest_route(client: Client) -> None:
    body = plan(client).json()
    assert body["recommendation"] == {
        "route_id": "A",
        "deciding_factor": "travel_time",
        "runner_up_id": body["recommendation"]["runner_up_id"],
    }
    assert body["recommendation"]["runner_up_id"] in {"B", "C"}


def test_a_storm_moves_the_recommendation_to_the_route_with_fewer_severe_miles(
    client: Client, settings: Any
) -> None:
    settings.TRIPS_FORECAST_PROVIDER = f"{FAKES}.fetch_storm_west"
    body = plan(client, load_weight_lb=42_000).json()

    severe = {r["id"]: r["miles_by_level"]["severe"] for r in body["routes"]}
    assert severe["C"] < severe["A"] < severe["B"]
    assert body["recommendation"]["route_id"] == "C"
    assert body["recommendation"]["deciding_factor"] == "severe_miles"
    assert body["recommendation"]["runner_up_id"] == "A"

    stormy = next(c for c in body["routes"][0]["checkpoints"] if c["risk"]["level"] == "severe")
    assert stormy["weather"]["wind_mph"] == pytest.approx(40)
    assert stormy["risk"]["load_escalated"] is True


def test_a_lighter_load_in_the_same_storm_is_high_not_severe(client: Client, settings: Any) -> None:
    settings.TRIPS_FORECAST_PROVIDER = f"{FAKES}.fetch_storm_west"
    body = plan(client, load_weight_lb=20_000).json()
    for route in body["routes"]:
        assert route["miles_by_level"]["severe"] == 0
    assert any(r["miles_by_level"]["high"] > 0 for r in body["routes"])


def test_when_every_route_crosses_no_travel_weather_each_route_says_so(
    client: Client, settings: Any
) -> None:
    settings.TRIPS_FORECAST_PROVIDER = f"{FAKES}.fetch_gale_everywhere"
    body = plan(client).json()
    assert all(r["miles_by_level"]["no_travel"] > 0 for r in body["routes"])
    assert body["recommendation"]["route_id"] in {"A", "B", "C"}


def test_long_trips_include_hours_of_service_stops(client: Client) -> None:
    body = plan(client, destination=CHICAGO, sample_interval_mi=50).json()
    route = body["routes"][0]

    assert 11 * HOUR < route["driving_s"] < 19 * HOUR
    assert route["total_s"] - route["driving_s"] == pytest.approx(10.5 * HOUR)
    assert [s["kind"] for s in route["stops"]] == ["break", "off_duty"]

    rest = route["stops"][1]
    rest_start, rest_end = parse(rest["starts_at"]), parse(rest["ends_at"])
    assert rest_end - rest_start == timedelta(hours=10)
    after_rest = [c for c in route["checkpoints"] if c["mile"] > rest["mile"]]
    assert after_rest
    assert all(parse(c["eta"]) > rest_end for c in after_rest)


def test_the_heatmap_covers_48_hours_and_stays_within_the_node_cap(client: Client) -> None:
    body = plan(client).json()
    heatmap = body["heatmap"]
    assert heatmap["spacing_deg"] > 0
    assert 0 < len(heatmap["nodes"]) <= 200
    for node in heatmap["nodes"]:
        assert len(node["levels"]) == 49
        assert set(node["levels"]) <= {0, 1, 2, 3, 4}

    for route in body["routes"]:
        positions = route["positions_by_hour"]
        assert len(positions) == 49
        assert positions[0] == pytest.approx([DALLAS["lat"], DALLAS["lon"]], abs=0.01)
        assert positions[-1] == pytest.approx(
            [OKLAHOMA_CITY["lat"], OKLAHOMA_CITY["lon"]], abs=0.01
        )


@pytest.mark.parametrize(
    ("overrides", "field"),
    [
        ({"destination": DALLAS}, "destination"),
        ({"departure_at": "__past__"}, "departure_at"),
        ({"departure_at": "__too_far__"}, "departure_at"),
        ({"departure_at": "2026-12-04T08:00:00"}, "departure_at"),
        ({"load_weight_lb": -1}, "load_weight_lb"),
        ({"load_weight_lb": 80_001}, "load_weight_lb"),
        ({"sample_interval_mi": 15}, "sample_interval_mi"),
        ({"origin": {"lat": 91, "lon": 0}}, "origin"),
        ({"origin": {"lat": 0, "lon": -181}}, "origin"),
    ],
)
def test_invalid_input_is_rejected_with_the_field_named(
    client: Client, overrides: dict[str, Any], field: str
) -> None:
    if overrides.get("departure_at") == "__past__":
        overrides = {"departure_at": departure(hours_from_now=-2)}
    if overrides.get("departure_at") == "__too_far__":
        overrides = {"departure_at": departure(hours_from_now=24 * 7 + 1)}
    response = plan(client, **overrides)
    assert response.status_code == 400, response.content
    assert field in response.json()


@pytest.mark.parametrize(
    ("setting", "fake", "status"),
    [
        ("TRIPS_ROUTE_PROVIDER", "fetch_no_route", 422),
        ("TRIPS_ROUTE_PROVIDER", "fetch_routing_down", 502),
        ("TRIPS_FORECAST_PROVIDER", "fetch_weather_down", 502),
        ("TRIPS_FORECAST_PROVIDER", "fetch_rate_limited", 503),
    ],
)
def test_provider_failures_map_to_clear_errors(
    client: Client, settings: Any, setting: str, fake: str, status: int
) -> None:
    setattr(settings, setting, f"{FAKES}.{fake}")
    response = plan(client)
    assert response.status_code == status
    assert response.json()["detail"]
    assert "routes" not in response.json()


def test_a_complete_route_search_says_so(client: Client) -> None:
    assert plan(client).json()["routes_complete"] is True


def test_a_route_search_an_outage_cut_short_says_so(client: Client, settings: Any) -> None:
    settings.TRIPS_ROUTE_PROVIDER = f"{FAKES}.fetch_routes_cut_short"
    body = plan(client).json()
    assert body["routes_complete"] is False
    assert [r["id"] for r in body["routes"]] == ["A"]
    assert body["recommendation"]["deciding_factor"] == "only_route"
