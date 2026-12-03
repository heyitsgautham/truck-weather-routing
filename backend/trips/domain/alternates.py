"""Extra route options for when the router finds fewer alternates than asked for."""

import math
from collections.abc import Iterable

from trips.domain.geo import EARTH_RADIUS_MI, LatLon, haversine_mi
from trips.domain.path import RoutePath, checkpoint_miles

MI_PER_DEG = math.radians(EARTH_RADIUS_MI)
MIN_OFFSET_MI = 20.0
OFFSET_SHARE = 0.2
NEAR_MI = 1.0
SAMPLE_EVERY_MI = 0.5
# Valhalla's own alternates share at most 73% by this measure (Seattle to Boise, 7 alternates on
# 4 trips), and a route forced through a point beside the best route shares 100%.
MAX_SHARED = 0.8


def via_points(origin: LatLon, destination: LatLon) -> tuple[LatLon, LatLon]:
    """Two points off the middle of the straight line between the places, one to each side.

    Each sits at right angles to the line, max(20 mi, 20% of its length) from its midpoint.
    """
    mid = LatLon(lat=(origin.lat + destination.lat) / 2, lon=(origin.lon + destination.lon) / 2)
    mi_per_deg_lon = MI_PER_DEG * math.cos(math.radians(mid.lat))
    east_mi = (destination.lon - origin.lon) * mi_per_deg_lon
    north_mi = (destination.lat - origin.lat) * MI_PER_DEG
    length_mi = math.hypot(east_mi, north_mi)
    scale = max(MIN_OFFSET_MI, OFFSET_SHARE * length_mi) / length_mi
    # Turning (east, north) a quarter turn gives (-north, east).
    d_lat, d_lon = east_mi * scale / MI_PER_DEG, -north_mi * scale / mi_per_deg_lon
    return (
        LatLon(lat=mid.lat + d_lat, lon=mid.lon + d_lon),
        LatLon(lat=mid.lat - d_lat, lon=mid.lon - d_lon),
    )


def overlap_share(route: RoutePath, other: RoutePath) -> float:
    """Share of the route's length that runs within NEAR_MI of the other route."""
    widest_lat = max(abs(point.lat) for point in (*route.points, *other.points))
    # Cells at least NEAR_MI across, so a near point is in the same cell or a neighbouring one.
    cell_deg = NEAR_MI / (MI_PER_DEG * math.cos(math.radians(widest_lat)))

    def cell(point: LatLon) -> tuple[int, int]:
        return math.floor(point.lat / cell_deg), math.floor(point.lon / cell_deg)

    other_by_cell: dict[tuple[int, int], list[LatLon]] = {}
    for point in _samples(other):
        other_by_cell.setdefault(cell(point), []).append(point)

    def is_near(point: LatLon) -> bool:
        row, col = cell(point)
        return any(
            haversine_mi(point, near) <= NEAR_MI
            for r in (row - 1, row, row + 1)
            for c in (col - 1, col, col + 1)
            for near in other_by_cell.get((r, c), ())
        )

    samples = _samples(route)
    return sum(is_near(point) for point in samples) / len(samples)


def differs_from_all(route: RoutePath, kept: Iterable[RoutePath]) -> bool:
    return all(overlap_share(route, other) <= MAX_SHARED for other in kept)


def _samples(path: RoutePath) -> list[LatLon]:
    """Points every SAMPLE_EVERY_MI along the route, so each stands for the same length of road."""
    return [path.at_mile(mile)[0] for mile in checkpoint_miles(path.length_mi, SAMPLE_EVERY_MI)]
