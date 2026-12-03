import pytest

from trips.domain.risk import RiskLevel, Weather, assess

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = (
    RiskLevel.LOW,
    RiskLevel.MODERATE,
    RiskLevel.HIGH,
    RiskLevel.SEVERE,
    RiskLevel.NO_TRAVEL,
)


def weather(*, wind: float = 0.0, rain: float = 0.0, snow: float = 0.0) -> Weather:
    return Weather(wind_mph=wind, rain_in_per_hr=rain, snow_in_per_hr=snow)


def test_levels_are_ordered_from_low_to_no_travel() -> None:
    assert LOW < MODERATE < HIGH < SEVERE < NO_TRAVEL


@pytest.mark.parametrize(
    ("wind", "expected"),
    [
        (0, LOW),
        (24.99, LOW),
        (25, MODERATE),
        (34.99, MODERATE),
        (35, HIGH),
        (44.99, HIGH),
        (45, SEVERE),
        (54.99, SEVERE),
        (55, NO_TRAVEL),
        (80, NO_TRAVEL),
    ],
)
def test_wind_bands_for_a_light_load(wind: float, expected: RiskLevel) -> None:
    risk = assess(weather(wind=wind), load_lb=10_000)
    assert risk.wind == expected
    assert risk.level == expected
    assert risk.load_escalated is False


@pytest.mark.parametrize(
    ("rain", "expected"),
    [
        (0, LOW),
        (0.0999, LOW),
        (0.10, MODERATE),
        (0.2499, MODERATE),
        (0.25, HIGH),
        (0.4999, HIGH),
        (0.50, SEVERE),
        (1.00, SEVERE),
        (1.0001, NO_TRAVEL),
    ],
)
def test_rain_bands(rain: float, expected: RiskLevel) -> None:
    risk = assess(weather(rain=rain), load_lb=0)
    assert risk.rain == expected
    assert risk.level == expected


@pytest.mark.parametrize(
    ("snow", "expected"),
    [
        (0, LOW),
        (0.4999, LOW),
        (0.5, MODERATE),
        (0.9999, MODERATE),
        (1.0, HIGH),
        (1.9999, HIGH),
        (2.0, SEVERE),
        (3.0, SEVERE),
        (3.0001, NO_TRAVEL),
    ],
)
def test_snow_bands(snow: float, expected: RiskLevel) -> None:
    risk = assess(weather(snow=snow), load_lb=0)
    assert risk.snow == expected
    assert risk.level == expected


@pytest.mark.parametrize(
    ("wind", "load_lb", "expected", "escalated"),
    [
        (55, 0, NO_TRAVEL, False),
        (45, 30_000, SEVERE, False),
        (45, 30_001, NO_TRAVEL, True),
        (54.99, 80_000, NO_TRAVEL, True),
        (35, 40_000, HIGH, False),
        (35, 40_001, SEVERE, True),
        (44.99, 80_000, SEVERE, True),
        (34.99, 80_000, MODERATE, False),
    ],
)
def test_load_rules_raise_the_wind_level(
    wind: float, load_lb: int, expected: RiskLevel, escalated: bool
) -> None:
    risk = assess(weather(wind=wind), load_lb=load_lb)
    assert risk.wind == expected
    assert risk.level == expected
    assert risk.load_escalated is escalated


def test_overall_level_is_the_worst_factor() -> None:
    risk = assess(weather(wind=30, rain=0.3, snow=0.6), load_lb=0)
    assert (risk.wind, risk.rain, risk.snow) == (MODERATE, HIGH, MODERATE)
    assert risk.level == HIGH


def test_load_rule_applies_before_taking_the_worst_factor() -> None:
    risk = assess(weather(wind=40, rain=0.3), load_lb=45_000)
    assert (risk.wind, risk.rain) == (SEVERE, HIGH)
    assert risk.level == SEVERE
