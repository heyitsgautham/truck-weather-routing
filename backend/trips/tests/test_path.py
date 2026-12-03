import pytest

from trips.domain.geo import LatLon, haversine_mi
from trips.domain.path import Maneuver, RoutePath, checkpoint_miles


def test_checkpoints_start_at_the_origin_repeat_every_interval_and_end_at_the_destination() -> None:
    assert checkpoint_miles(100.0, 25) == [0, 25, 50, 75, 100]
    assert checkpoint_miles(110.0, 25) == [0, 25, 50, 75, 100, 110]
    assert checkpoint_miles(20.0, 25) == [0, 20]
    assert checkpoint_miles(100.4, 10)[-2:] == [100, pytest.approx(100.4)]


def test_haversine_matches_a_known_distance() -> None:
    dallas = LatLon(32.7767, -96.7970)
    chicago = LatLon(41.8781, -87.6298)
    # WGS84 geodesic distance is 804.46 mi, and a spherical Earth gives 804.66.
    assert haversine_mi(dallas, chicago) == pytest.approx(804.5, abs=1)


# A straight line north along the prime meridian, 11 points 0.1 degrees apart.
POINTS = [LatLon(lat=i / 10, lon=0.0) for i in range(11)]
# The first half takes 1000 s to drive and the second half 3000 s.
MANEUVERS = [
    Maneuver(begin_index=0, end_index=5, time_s=1000),
    Maneuver(begin_index=5, end_index=10, time_s=3000),
]


@pytest.fixture
def path() -> RoutePath:
    return RoutePath.from_shape(POINTS, MANEUVERS)


def test_length_and_driving_time_come_from_the_shape(path: RoutePath) -> None:
    assert path.length_mi == pytest.approx(haversine_mi(POINTS[0], POINTS[-1]))
    assert path.drive_s == pytest.approx(4000)


def test_position_and_driving_time_at_a_mile(path: RoutePath) -> None:
    start, start_s = path.at_mile(0)
    assert (start.lat, start.lon, start_s) == (0, 0, 0)

    middle, middle_s = path.at_mile(path.length_mi / 2)
    assert middle.lat == pytest.approx(0.5)
    assert middle_s == pytest.approx(1000)

    three_quarters, three_quarters_s = path.at_mile(path.length_mi * 0.75)
    assert three_quarters.lat == pytest.approx(0.75)
    assert three_quarters_s == pytest.approx(2500)

    end, end_s = path.at_mile(path.length_mi)
    assert end.lat == pytest.approx(1.0)
    assert end_s == pytest.approx(4000)


def test_position_at_a_driving_time(path: RoutePath) -> None:
    point, mile = path.at_drive_s(2500)
    assert point.lat == pytest.approx(0.75)
    assert mile == pytest.approx(path.length_mi * 0.75)

    past_the_end, _ = path.at_drive_s(10_000)
    assert past_the_end.lat == pytest.approx(1.0)
