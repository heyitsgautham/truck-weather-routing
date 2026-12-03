import math
from bisect import bisect_right
from dataclasses import dataclass
from enum import IntEnum


class RiskLevel(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4


# Lower bounds of Moderate, High, Severe and No Travel.
# A value on a bound takes the higher level.
# Rain and snow are No Travel only above their limit, so that bound is the next float up.
WIND_MPH = (25.0, 35.0, 45.0, 55.0)
RAIN_IN_PER_HR = (0.10, 0.25, 0.50, math.nextafter(1.00, math.inf))
SNOW_IN_PER_HR = (0.5, 1.0, 2.0, math.nextafter(3.0, math.inf))

# (wind level at least, load over lb, raised wind level)
LOAD_RULES = (
    (RiskLevel.HIGH, 40_000, RiskLevel.SEVERE),
    (RiskLevel.SEVERE, 30_000, RiskLevel.NO_TRAVEL),
)


@dataclass(frozen=True, slots=True)
class Weather:
    wind_mph: float
    rain_in_per_hr: float
    snow_in_per_hr: float


@dataclass(frozen=True, slots=True)
class Risk:
    wind: RiskLevel
    rain: RiskLevel
    snow: RiskLevel
    load_escalated: bool

    @property
    def level(self) -> RiskLevel:
        return max(self.wind, self.rain, self.snow)


def _level(value: float, bounds: tuple[float, ...]) -> RiskLevel:
    return RiskLevel(bisect_right(bounds, value))


def assess(weather: Weather, load_lb: int) -> Risk:
    wind_alone = _level(weather.wind_mph, WIND_MPH)
    raised_by_load = [
        raised for floor, over_lb, raised in LOAD_RULES if wind_alone >= floor and load_lb > over_lb
    ]
    wind = max([wind_alone, *raised_by_load])
    return Risk(
        wind=wind,
        rain=_level(weather.rain_in_per_hr, RAIN_IN_PER_HR),
        snow=_level(weather.snow_in_per_hr, SNOW_IN_PER_HR),
        load_escalated=wind > wind_alone,
    )
