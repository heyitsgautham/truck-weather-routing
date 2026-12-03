import math

import polyline
import pytest

from trips.providers.base import ProviderUnavailableError
from trips.providers.valhalla import parse_routes


def body(time_s: float) -> dict[str, object]:
    shape = polyline.encode([(32.0, -97.0), (32.1, -97.0)], 6)
    maneuvers = [{"begin_shape_index": 0, "end_shape_index": 1, "time": time_s}]
    return {"trip": {"legs": [{"shape": shape, "maneuvers": maneuvers}]}}


def test_a_well_formed_trip_parses() -> None:
    (route,) = parse_routes(body(600.0))
    assert len(route.points) == 2
    assert route.maneuvers[0].time_s == 600.0


@pytest.mark.parametrize("time_s", [math.inf, math.nan, -1.0])
def test_a_maneuver_time_that_is_not_a_finite_duration_is_rejected(time_s: float) -> None:
    with pytest.raises(ProviderUnavailableError):
        parse_routes(body(time_s))
