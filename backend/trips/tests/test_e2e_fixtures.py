"""Writes the plans the frontend's Playwright tests replay, from the real view and fake providers.

Run with UPDATE_E2E_FIXTURES=1 after any change to the plan contract or the planning logic.
"""

import json
import os
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from django.core.cache import cache
from django.test import Client

FIXTURES = Path(__file__).resolve().parents[3] / "frontend" / "e2e" / "fixtures"
FAKES = "trips.tests.fakes"

pytestmark = pytest.mark.skipif(
    os.environ.get("UPDATE_E2E_FIXTURES") != "1",
    reason="set UPDATE_E2E_FIXTURES=1 to rewrite the frontend plan fixtures",
)


@pytest.fixture(autouse=True)
def empty_cache() -> Iterator[None]:
    cache.clear()
    yield
    cache.clear()


@pytest.mark.parametrize(
    ("fixture", "forecast"),
    [("plan.json", "fetch_storm_cell"), ("plan-unsafe.json", "fetch_gale_everywhere")],
)
def test_write_plan_fixture(client: Client, settings: Any, fixture: str, forecast: str) -> None:
    settings.TRIPS_ROUTE_PROVIDER = f"{FAKES}.fetch_routes"
    settings.TRIPS_FORECAST_PROVIDER = f"{FAKES}.{forecast}"
    # 6 AM tomorrow in Dallas.
    departure = (datetime.now(UTC) + timedelta(days=1)).replace(
        hour=12, minute=0, second=0, microsecond=0
    )
    response = client.post(
        "/api/trips/plan",
        {
            "origin": {"lat": 32.7767, "lon": -96.7970},
            "destination": {"lat": 41.8781, "lon": -87.6298},
            "departure_at": departure.isoformat(),
            "load_weight_lb": 42_000,
            "sample_interval_mi": 25,
        },
        content_type="application/json",
    )
    assert response.status_code == 200, response.content
    body = json.dumps(response.json(), indent=2, sort_keys=True)
    (FIXTURES / fixture).write_text(body + "\n")
