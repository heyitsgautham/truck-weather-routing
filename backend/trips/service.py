from dataclasses import dataclass
from datetime import datetime
from typing import Any

from trips.domain.geo import LatLon


@dataclass(frozen=True, slots=True)
class TripRequest:
    origin: LatLon
    destination: LatLon
    departure_at: datetime
    load_weight_lb: int
    sample_interval_mi: int


def plan_trip(request: TripRequest) -> Any:
    raise NotImplementedError
