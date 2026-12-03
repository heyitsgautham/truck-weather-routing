from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Maneuver:
    """A stretch of the route shape, from begin_index to end_index, that takes time_s to drive."""

    begin_index: int
    end_index: int
    time_s: float
