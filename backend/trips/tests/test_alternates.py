import math
from itertools import pairwise

import pytest

from trips.domain.alternates import differs_from_all, overlap_share, via_points
from trips.domain.geo import LatLon, haversine_mi
from trips.domain.path import Maneuver, RoutePath

DALLAS = LatLon(32.7767, -96.7970)
HOUSTON = LatLon(29.7604, -95.3698)
# A road due north for 138 miles, so a shift east is a shift sideways.
SOUTH = LatLon(31.0, -96.0)
NORTH = LatLon(33.0, -96.0)
MILES_PER_DEG = 69.09


def path(*corners: LatLon, steps: int = 100) -> RoutePath:
    """A route along straight lines through the corners, with `steps` shape points per line."""
    points = [corners[0]]
    for start, end in pairwise(corners):
        points += [
            LatLon(
                lat=start.lat + (end.lat - start.lat) * i / steps,
                lon=start.lon + (end.lon - start.lon) * i / steps,
            )
            for i in range(1, steps + 1)
        ]
    maneuver = Maneuver(begin_index=0, end_index=len(points) - 1, time_s=3600)
    return RoutePath.from_shape(points, [maneuver])


def north(point: LatLon, miles: float) -> LatLon:
    return LatLon(lat=point.lat + miles / MILES_PER_DEG, lon=point.lon)


def east(point: LatLon, miles: float) -> LatLon:
    mi_per_deg_lon = MILES_PER_DEG * math.cos(math.radians(point.lat))
    return LatLon(lat=point.lat, lon=point.lon + miles / mi_per_deg_lon)


def test_via_points_sit_on_the_perpendicular_bisector_one_to_each_side() -> None:
    first, second = via_points(DALLAS, HOUSTON)
    for via in (first, second):
        assert haversine_mi(via, DALLAS) == pytest.approx(haversine_mi(via, HOUSTON), rel=0.005)
    midpoint = LatLon((DALLAS.lat + HOUSTON.lat) / 2, (DALLAS.lon + HOUSTON.lon) / 2)
    assert haversine_mi(first, midpoint) == pytest.approx(haversine_mi(second, midpoint), rel=0.01)
    assert haversine_mi(first, second) > haversine_mi(first, midpoint)


def test_via_points_sit_a_fifth_of_the_trip_out_on_long_trips() -> None:
    first, second = via_points(DALLAS, HOUSTON)
    straight_mi = haversine_mi(DALLAS, HOUSTON)
    assert haversine_mi(first, second) == pytest.approx(2 * 0.2 * straight_mi, rel=0.01)


def test_via_points_sit_at_least_20_miles_out_on_short_trips() -> None:
    first, second = via_points(DALLAS, north(DALLAS, 30))
    assert haversine_mi(first, second) == pytest.approx(40, rel=0.01)


def test_a_route_overlaps_itself_completely() -> None:
    route = path(SOUTH, NORTH)
    assert overlap_share(route, route) == pytest.approx(1)


def test_a_road_half_a_mile_away_counts_as_the_same_route() -> None:
    beside = path(east(SOUTH, 0.5), east(NORTH, 0.5))
    assert overlap_share(beside, path(SOUTH, NORTH)) == pytest.approx(1)


def test_a_road_two_miles_away_is_a_different_route() -> None:
    apart = path(east(SOUTH, 2), east(NORTH, 2))
    assert overlap_share(apart, path(SOUTH, NORTH)) == 0


def test_a_route_that_forks_off_halfway_overlaps_by_the_shared_half() -> None:
    middle = north(SOUTH, 69)
    to_the_west = path(SOUTH, middle, LatLon(33.0, -97.0))
    to_the_east = path(SOUTH, middle, LatLon(33.0, -95.0))
    shared_share = haversine_mi(SOUTH, middle) / to_the_west.length_mi
    assert overlap_share(to_the_west, to_the_east) == pytest.approx(shared_share, abs=0.02)


def test_overlap_follows_the_road_between_sparse_shape_points() -> None:
    dense = path(SOUTH, NORTH, steps=500)
    sparse = path(SOUTH, NORTH, steps=1)
    assert overlap_share(dense, sparse) == pytest.approx(1)


def test_a_route_is_kept_only_if_it_differs_from_every_kept_route() -> None:
    route = path(SOUTH, NORTH)
    beside = path(east(SOUTH, 0.5), east(NORTH, 0.5))
    apart = path(east(SOUTH, 20), east(NORTH, 20))
    assert differs_from_all(apart, [route])
    assert not differs_from_all(beside, [apart, route])
    assert differs_from_all(route, [])
