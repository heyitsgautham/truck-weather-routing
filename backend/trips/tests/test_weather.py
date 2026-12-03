from datetime import UTC, datetime, timedelta

import pytest

from trips.domain.weather import HourlySeries

T0 = datetime(2026, 12, 4, 6, tzinfo=UTC)

# Open-Meteo reports rain and snow at hour T as the total for the hour that ends at T,
# and wind at hour T as the value at that instant.
SERIES = HourlySeries(
    start=T0,
    wind_mph=(10.0, 20.0, 30.0, 40.0),
    rain_in_per_hr=(0.0, 0.1, 0.2, 0.3),
    snow_in_per_hr=(0.0, 0.5, 1.0, 1.5),
)


def test_on_the_hour_uses_that_hour() -> None:
    w = SERIES.at(T0 + timedelta(hours=1))
    assert (w.wind_mph, w.rain_in_per_hr, w.snow_in_per_hr) == (20.0, 0.1, 0.5)


def test_between_hours_wind_interpolates_and_rain_uses_the_hour_containing_the_time() -> None:
    w = SERIES.at(T0 + timedelta(hours=1, minutes=30))
    assert w.wind_mph == pytest.approx(25.0)
    assert w.rain_in_per_hr == pytest.approx(0.2)
    assert w.snow_in_per_hr == pytest.approx(1.0)


def test_just_before_an_hour_still_reads_that_hours_precipitation() -> None:
    w = SERIES.at(T0 + timedelta(minutes=59))
    assert w.rain_in_per_hr == pytest.approx(0.1)


def test_a_time_outside_the_series_is_an_error() -> None:
    with pytest.raises(ValueError, match="outside"):
        SERIES.at(T0 + timedelta(hours=3, minutes=1))
    with pytest.raises(ValueError, match="outside"):
        SERIES.at(T0 - timedelta(minutes=1))
