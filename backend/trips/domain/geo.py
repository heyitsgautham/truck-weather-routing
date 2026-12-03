import math
from dataclasses import dataclass

EARTH_RADIUS_MI = 3958.8


@dataclass(frozen=True, slots=True)
class LatLon:
    lat: float
    lon: float


def haversine_mi(a: LatLon, b: LatLon) -> float:
    phi_a, phi_b = math.radians(a.lat), math.radians(b.lat)
    d_phi = phi_b - phi_a
    d_lambda = math.radians(b.lon - a.lon)
    h = math.sin(d_phi / 2) ** 2 + math.cos(phi_a) * math.cos(phi_b) * math.sin(d_lambda / 2) ** 2
    return 2 * EARTH_RADIUS_MI * math.asin(math.sqrt(h))
