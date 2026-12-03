import pytest

from trips.domain.ranking import (
    DecidingFactor,
    RouteRisk,
    miles_by_level,
    recommend,
    risk_to_one_decimal,
    whole_miles,
)
from trips.domain.risk import RiskLevel

HOUR = 3600.0


def test_each_checkpoint_covers_half_the_gap_to_each_neighbour() -> None:
    miles = miles_by_level(
        checkpoint_miles=[0, 25, 50, 60],
        levels=[RiskLevel.LOW, RiskLevel.SEVERE, RiskLevel.LOW, RiskLevel.HIGH],
        length_mi=60,
    )
    assert miles == {
        RiskLevel.LOW: pytest.approx(12.5 + 17.5),
        RiskLevel.MODERATE: 0,
        RiskLevel.HIGH: pytest.approx(5),
        RiskLevel.SEVERE: pytest.approx(25),
        RiskLevel.NO_TRAVEL: 0,
    }
    assert sum(miles.values()) == pytest.approx(60)


def test_average_risk_is_weighted_by_distance() -> None:
    route = RouteRisk(
        route_id="A",
        miles_by_level={
            RiskLevel.LOW: 30,
            RiskLevel.MODERATE: 0,
            RiskLevel.HIGH: 10,
            RiskLevel.SEVERE: 20,
            RiskLevel.NO_TRAVEL: 0,
        },
        total_s=HOUR,
    )
    assert route.average_risk == pytest.approx((2 * 10 + 3 * 20) / 60)


def test_rounding_is_half_up_like_the_ui() -> None:
    assert whole_miles(10.5) == 11
    assert whole_miles(10.49) == 10
    assert risk_to_one_decimal(0.25) == pytest.approx(0.3)
    assert risk_to_one_decimal(0.14) == pytest.approx(0.1)


def route(
    route_id: str,
    *,
    hours: float = 10,
    no_travel: float = 0,
    severe: float = 0,
    high: float = 0,
    moderate: float = 0,
    length: float = 100,
) -> RouteRisk:
    low = length - no_travel - severe - high - moderate
    return RouteRisk(
        route_id=route_id,
        miles_by_level={
            RiskLevel.LOW: low,
            RiskLevel.MODERATE: moderate,
            RiskLevel.HIGH: high,
            RiskLevel.SEVERE: severe,
            RiskLevel.NO_TRAVEL: no_travel,
        },
        total_s=hours * HOUR,
    )


def test_a_single_route_is_recommended_on_its_own() -> None:
    rec = recommend([route("A")])
    assert (rec.route_id, rec.deciding_factor, rec.runner_up_id) == (
        "A",
        DecidingFactor.ONLY_ROUTE,
        None,
    )


def test_no_travel_miles_outrank_severe_miles() -> None:
    rec = recommend([route("A", no_travel=10), route("B", severe=80)])
    assert (rec.route_id, rec.deciding_factor, rec.runner_up_id) == (
        "B",
        DecidingFactor.NO_TRAVEL_MILES,
        "A",
    )


def test_fewest_severe_miles_beats_a_faster_route() -> None:
    rec = recommend([route("A", severe=40, hours=8), route("B", high=60, hours=12)])
    assert (rec.route_id, rec.deciding_factor) == ("B", DecidingFactor.SEVERE_MILES)


def test_fewest_high_miles_comes_next() -> None:
    rec = recommend([route("A", high=30), route("B", high=10, hours=12)])
    assert (rec.route_id, rec.deciding_factor) == ("B", DecidingFactor.HIGH_MILES)


def test_lower_average_risk_beats_a_faster_route() -> None:
    rec = recommend([route("A", moderate=50, hours=8), route("B", hours=12)])
    assert (rec.route_id, rec.deciding_factor) == ("B", DecidingFactor.AVERAGE_RISK)


def test_average_risk_is_compared_at_one_decimal() -> None:
    # 0.10 and 0.14 both show as 0.1, so the faster route wins.
    rec = recommend([route("A", moderate=10, hours=11), route("B", moderate=14, hours=10)])
    assert (rec.route_id, rec.deciding_factor) == ("B", DecidingFactor.TRAVEL_TIME)


def test_miles_are_compared_as_whole_miles() -> None:
    # 10.4 and 10.2 both show as 10 mi, and 0.312 and 0.306 both show as 0.3.
    rec = recommend([route("A", severe=10.4, hours=10), route("B", severe=10.2, hours=11)])
    assert (rec.route_id, rec.deciding_factor) == ("A", DecidingFactor.TRAVEL_TIME)

    rec = recommend([route("A", severe=10.5), route("B", severe=10.4)])
    assert (rec.route_id, rec.deciding_factor) == ("B", DecidingFactor.SEVERE_MILES)


def test_identical_routes_tie_and_the_first_listed_wins() -> None:
    rec = recommend([route("A"), route("B")])
    assert (rec.route_id, rec.deciding_factor, rec.runner_up_id) == ("A", DecidingFactor.TIE, "B")


def test_the_runner_up_is_the_second_best_route() -> None:
    rec = recommend([route("A", severe=50), route("B", high=5), route("C", high=20)])
    assert (rec.route_id, rec.deciding_factor, rec.runner_up_id) == (
        "B",
        DecidingFactor.HIGH_MILES,
        "C",
    )


def test_recommending_from_no_routes_is_an_error() -> None:
    with pytest.raises(ValueError, match="at least one route"):
        recommend([])


def test_any_exposure_shows_as_at_least_one_mile() -> None:
    assert whole_miles(0.2) == 1
    assert whole_miles(0.0) == 0


def test_a_tiny_no_travel_exposure_still_loses() -> None:
    # A No Travel destination on a 100.4 mi route sampled every 25 mi covers only 0.2 mi.
    rec = recommend([route("A", no_travel=0.2, hours=8), route("B", hours=12)])
    assert (rec.route_id, rec.deciding_factor) == ("B", DecidingFactor.NO_TRAVEL_MILES)


def test_the_shortest_travel_time_wins_even_by_a_second() -> None:
    a = RouteRisk(route_id="A", miles_by_level=route("A").miles_by_level, total_s=3601)
    b = RouteRisk(route_id="B", miles_by_level=route("B").miles_by_level, total_s=3602)
    rec = recommend([b, a])
    assert (rec.route_id, rec.deciding_factor, rec.runner_up_id) == (
        "A",
        DecidingFactor.TRAVEL_TIME,
        "B",
    )
