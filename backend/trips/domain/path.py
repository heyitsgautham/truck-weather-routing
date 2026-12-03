import math
from bisect import bisect_right
from collections.abc import Sequence
from dataclasses import dataclass
from itertools import accumulate, pairwise

from trips.domain.geo import LatLon, haversine_mi


@dataclass(frozen=True, slots=True)
class Maneuver:
    """A stretch of the route shape, from begin_index to end_index, that takes time_s to drive."""

    begin_index: int
    end_index: int
    time_s: float


@dataclass(frozen=True, slots=True)
class RoutePath:
    """The truck reaches points[i] after miles[i] miles and seconds[i] seconds of driving."""

    points: tuple[LatLon, ...]
    miles: tuple[float, ...]
    seconds: tuple[float, ...]

    @classmethod
    def from_shape(cls, points: Sequence[LatLon], maneuvers: Sequence[Maneuver]) -> "RoutePath":
        """Spreads each maneuver's time over its segments by distance."""
        segment_mi = [haversine_mi(a, b) for a, b in pairwise(points)]
        segment_s = [0.0] * len(segment_mi)
        for maneuver in maneuvers:
            span = range(maneuver.begin_index, maneuver.end_index)
            span_mi = sum(segment_mi[i] for i in span)
            for i in span:
                share = segment_mi[i] / span_mi if span_mi else 1 / len(span)
                segment_s[i] = maneuver.time_s * share
        return cls(
            points=tuple(points),
            miles=tuple(accumulate(segment_mi, initial=0.0)),
            seconds=tuple(accumulate(segment_s, initial=0.0)),
        )

    @property
    def length_mi(self) -> float:
        return self.miles[-1]

    @property
    def drive_s(self) -> float:
        return self.seconds[-1]

    def at_mile(self, mile: float) -> tuple[LatLon, float]:
        """Position and driving time at this mile, clamped to the ends."""
        return self._interpolate(self.miles, mile, self.seconds)

    def at_drive_s(self, drive_s: float) -> tuple[LatLon, float]:
        """Position and mile after this much driving, clamped to the ends."""
        return self._interpolate(self.seconds, drive_s, self.miles)

    def _interpolate(
        self, marks: tuple[float, ...], value: float, other: tuple[float, ...]
    ) -> tuple[LatLon, float]:
        if value <= marks[0]:
            return self.points[0], other[0]
        if value >= marks[-1]:
            return self.points[-1], other[-1]
        i = bisect_right(marks, value) - 1
        t = (value - marks[i]) / (marks[i + 1] - marks[i])
        a, b = self.points[i], self.points[i + 1]
        point = LatLon(lat=a.lat + (b.lat - a.lat) * t, lon=a.lon + (b.lon - a.lon) * t)
        return point, other[i] + (other[i + 1] - other[i]) * t


def checkpoint_miles(length_mi: float, interval_mi: float) -> list[float]:
    """Every interval from the origin, then the destination."""
    return [i * interval_mi for i in range(math.ceil(length_mi / interval_mi))] + [length_mi]
