"""Solo-driver hours of service for a driver who starts the trip fresh.

The 14 h window never binds here, because a shift is 11 h of driving plus a 30 min break.
The 60/70 h weekly limits are out of scope.
"""

from collections.abc import Iterator
from dataclasses import dataclass
from enum import StrEnum
from itertools import count, takewhile

HOUR = 3600.0


class StopKind(StrEnum):
    BREAK = "break"
    OFF_DUTY = "off_duty"


@dataclass(frozen=True, slots=True)
class Stop:
    kind: StopKind
    drive_s: float
    duration_s: float


SHIFT_DRIVE_S = 11 * HOUR
SHIFT_STOPS = (
    Stop(StopKind.BREAK, drive_s=8 * HOUR, duration_s=0.5 * HOUR),
    Stop(StopKind.OFF_DUTY, drive_s=SHIFT_DRIVE_S, duration_s=10 * HOUR),
)


def _all_stops() -> Iterator[Stop]:
    for shift in count():
        for stop in SHIFT_STOPS:
            yield Stop(stop.kind, shift * SHIFT_DRIVE_S + stop.drive_s, stop.duration_s)


def stops_before(total_drive_s: float) -> list[Stop]:
    """Stops a trip of this much driving needs.

    A trip that ends exactly at a limit needs no stop there.
    """
    return list(takewhile(lambda stop: stop.drive_s < total_drive_s, _all_stops()))


def elapsed_s(drive_s: float) -> float:
    return drive_s + sum(stop.duration_s for stop in stops_before(drive_s))


def drive_s_at(elapsed: float) -> float:
    """Driving time done once `elapsed` seconds have passed, the inverse of elapsed_s.

    It stands still during stops.
    """
    stopped = 0.0
    for stop in _all_stops():
        starts_at = stop.drive_s + stopped
        if elapsed <= starts_at:
            break
        if elapsed < starts_at + stop.duration_s:
            return stop.drive_s
        stopped += stop.duration_s
    return elapsed - stopped
