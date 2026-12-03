"""Hourly forecasts from Open-Meteo through its official SDK.

The free tier allows 600 calls a minute and 10,000 a day, and every location in a request counts.
"""

import logging
import math
from collections.abc import Mapping, Sequence
from datetime import datetime, timedelta
from typing import Any

from django.core.cache import cache
from openmeteo_requests import Client, OpenMeteoRequestsError

from trips.domain.geo import LatLon
from trips.domain.weather import HourlySeries
from trips.providers.base import ProviderUnavailableError, RateLimitedError

logger = logging.getLogger(__name__)

URL = "https://api.open-meteo.com/v1/forecast"
TIMEOUT_S = 30
# Read back by position, in this order.
VARIABLES = ("wind_speed_10m", "rain", "showers", "snowfall")
UNAVAILABLE = "Weather service unavailable. Try again."


def fetch_hourly(
    points: Sequence[LatLon], start: datetime, end: datetime
) -> Mapping[LatLon, HourlySeries]:
    """Fetches only the points not already cached for this window, in one request.

    Points round to 0.01 degrees, about 1 km and finer than the 3 km forecast model,
    so nearby checkpoints and re-plans of the same trip share one forecast.
    """
    rounded = {point: LatLon(lat=round(point.lat, 2), lon=round(point.lon, 2)) for point in points}
    window = f"{start:%Y-%m-%dT%H}/{end:%Y-%m-%dT%H}"
    keys = {r: f"open-meteo:{r.lat},{r.lon}:{window}" for r in rounded.values()}
    found = cache.get_many(keys.values())
    missing = [r for r, key in keys.items() if key not in found]
    logger.info("forecast for %d points, %d from cache", len(keys), len(keys) - len(missing))
    if missing:
        fetched = dict(zip((keys[r] for r in missing), _request(missing, start, end), strict=True))
        cache.set_many(fetched)
        found |= fetched
    return {point: found[keys[r]] for point, r in rounded.items()}


def _request(points: Sequence[LatLon], start: datetime, end: datetime) -> list[HourlySeries]:
    params = {
        "latitude": [p.lat for p in points],
        "longitude": [p.lon for p in points],
        "hourly": list(VARIABLES),
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timezone": "GMT",
        "start_hour": f"{start:%Y-%m-%dT%H:%M}",
        "end_hour": f"{end:%Y-%m-%dT%H:%M}",
    }
    try:
        # POST, because a plan can send hundreds of locations.
        responses = Client().weather_api(URL, params, method="POST", timeout=TIMEOUT_S)
    except OpenMeteoRequestsError as exc:
        if "Minutely API request limit exceeded" in str(exc):
            raise RateLimitedError("Weather limit reached. Try again in a minute.") from exc
        raise ProviderUnavailableError(UNAVAILABLE) from exc

    hours = (end - start) // timedelta(hours=1) + 1
    try:
        if len(responses) != len(points):
            raise ValueError(f"asked for {len(points)} locations, got {len(responses)}")
        return [_series(response, start, hours) for response in responses]
    except ValueError as exc:
        raise ProviderUnavailableError(UNAVAILABLE) from exc


def _series(response: Any, start: datetime, hours: int) -> HourlySeries:
    hourly = response.Hourly()
    if hourly is None or hourly.Time() != int(start.timestamp()):
        raise ValueError(f"forecast does not start at {start}")
    if hourly.VariablesLength() != len(VARIABLES):
        raise ValueError(f"expected {len(VARIABLES)} variables, got {hourly.VariablesLength()}")
    wind, rain, showers, snow = (_values(hourly.Variables(i), hours) for i in range(len(VARIABLES)))
    return HourlySeries(
        start=start,
        wind_mph=wind,
        rain_in_per_hr=tuple(r + s for r, s in zip(rain, showers, strict=True)),
        snow_in_per_hr=snow,
    )


def _values(variable: Any, hours: int) -> tuple[float, ...]:
    if variable is None or variable.ValuesLength() != hours:
        raise ValueError(f"expected {hours} hourly values")
    values = tuple(float(variable.Values(j)) for j in range(hours))
    if not all(math.isfinite(v) for v in values):
        raise ValueError("forecast has missing values")
    return values
