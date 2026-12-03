import math
from dataclasses import dataclass
from datetime import datetime, timedelta

from trips.domain.risk import Weather

HOUR = timedelta(hours=1)


@dataclass(frozen=True, slots=True)
class HourlySeries:
    """Hourly values from `start`, on the hour in UTC.

    Wind at hour T is the value at that instant.
    Rain and snow at hour T are the totals for the hour that ends at T, as Open-Meteo reports them.
    """

    start: datetime
    wind_mph: tuple[float, ...]
    rain_in_per_hr: tuple[float, ...]
    snow_in_per_hr: tuple[float, ...]

    def __post_init__(self) -> None:
        if not len(self.wind_mph) == len(self.rain_in_per_hr) == len(self.snow_in_per_hr):
            raise ValueError("wind, rain and snow must cover the same hours")

    def at(self, t: datetime) -> Weather:
        hours = (t - self.start) / HOUR
        last = len(self.wind_mph) - 1
        if not 0 <= hours <= last:
            end = self.start + last * HOUR
            raise ValueError(f"{t} is outside the series from {self.start} to {end}")
        before, after = math.floor(hours), math.ceil(hours)
        wind_before, wind_after = self.wind_mph[before], self.wind_mph[after]
        return Weather(
            wind_mph=wind_before + (wind_after - wind_before) * (hours - before),
            rain_in_per_hr=self.rain_in_per_hr[after],
            snow_in_per_hr=self.snow_in_per_hr[after],
        )
