import pytest

from trips.domain.corridor import SPACINGS_DEG, heatmap_grid
from trips.domain.geo import LatLon, haversine_mi
from trips.domain.path import Maneuver, RoutePath

MILES_PER_DEG_LAT = 69.1


def line(start: LatLon, end: LatLon, steps: int = 200) -> RoutePath:
    points = [
        LatLon(
            lat=start.lat + (end.lat - start.lat) * i / steps,
            lon=start.lon + (end.lon - start.lon) * i / steps,
        )
        for i in range(steps + 1)
    ]
    return RoutePath.from_shape(points, [Maneuver(begin_index=0, end_index=steps, time_s=3600)])


DALLAS = LatLon(32.7767, -96.7970)
CHICAGO = LatLon(41.8781, -87.6298)
TULSA = LatLon(36.1540, -95.9928)


@pytest.fixture
def long_paths() -> list[RoutePath]:
    return [line(DALLAS, CHICAGO), line(DALLAS, TULSA), line(TULSA, CHICAGO)]


def test_grid_stays_within_the_node_cap(long_paths: list[RoutePath]) -> None:
    grid = heatmap_grid(long_paths, max_nodes=200)
    assert 0 < len(grid.nodes) <= 200
    assert grid.spacing_deg in SPACINGS_DEG


def test_every_route_point_has_a_grid_node_nearby(long_paths: list[RoutePath]) -> None:
    grid = heatmap_grid(long_paths, max_nodes=200)
    reach_mi = 0.75 * grid.spacing_deg * MILES_PER_DEG_LAT
    for path in long_paths:
        for point in path.points:
            assert min(haversine_mi(point, node) for node in grid.nodes) <= reach_mi


def test_a_short_trip_gets_the_finest_grid() -> None:
    grid = heatmap_grid([line(DALLAS, LatLon(32.9, -96.6))], max_nodes=200)
    assert grid.spacing_deg == min(SPACINGS_DEG)


def test_nodes_sit_on_a_fixed_lattice_so_the_cache_can_reuse_them(
    long_paths: list[RoutePath],
) -> None:
    grid = heatmap_grid(long_paths, max_nodes=200)
    for node in grid.nodes:
        assert (node.lat / grid.spacing_deg) == pytest.approx(round(node.lat / grid.spacing_deg))
        assert (node.lon / grid.spacing_deg) == pytest.approx(round(node.lon / grid.spacing_deg))
