from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import polyline
from django.conf import settings
from django.utils.module_loading import import_string

from trips.domain.corridor import heatmap_grid
from trips.domain.geo import LatLon
from trips.domain.hos import Stop, StopKind, drive_s_at, elapsed_s, stops_before
from trips.domain.path import RoutePath, checkpoint_miles
from trips.domain.ranking import (
    Recommendation,
    RouteRisk,
    miles_by_level,
    recommend,
    risk_to_one_decimal,
    whole_miles,
)
from trips.domain.risk import Risk, RiskLevel, Weather, assess
from trips.domain.weather import HourlySeries
from trips.providers.base import ForecastProvider, RouteProvider

TRACTOR_TRAILER_LB = 35_000
ROUTE_IDS = ("A", "B", "C")
FORECAST_HOURS = 48
HEATMAP_MAX_NODES = 200
HOUR = timedelta(hours=1)

Forecast = Mapping[LatLon, HourlySeries]


@dataclass(frozen=True, slots=True)
class TripRequest:
    origin: LatLon
    destination: LatLon
    departure_at: datetime
    load_weight_lb: int
    sample_interval_mi: int


# The plan, with attribute names matching PlanSerializer and risk levels as lowercase names.


@dataclass(frozen=True, slots=True)
class CheckpointRisk:
    level: str
    wind: str
    rain: str
    snow: str
    load_escalated: bool

    @classmethod
    def of(cls, risk: Risk) -> "CheckpointRisk":
        return cls(
            level=_name(risk.level),
            wind=_name(risk.wind),
            rain=_name(risk.rain),
            snow=_name(risk.snow),
            load_escalated=risk.load_escalated,
        )


@dataclass(frozen=True, slots=True)
class Checkpoint:
    mile: float
    lat: float
    lon: float
    eta: datetime
    weather: Weather
    risk: CheckpointRisk


@dataclass(frozen=True, slots=True)
class PlannedStop:
    kind: StopKind
    mile: float
    lat: float
    lon: float
    starts_at: datetime
    ends_at: datetime


@dataclass(frozen=True, slots=True)
class PlannedRoute:
    id: str
    polyline6: str
    distance_mi: float
    driving_s: float
    total_s: float
    arrival_at: datetime
    checkpoints: tuple[Checkpoint, ...]
    stops: tuple[PlannedStop, ...]
    miles_by_level: Mapping[str, int]
    average_risk: float
    positions_by_hour: tuple[tuple[float, float], ...]


@dataclass(frozen=True, slots=True)
class HeatmapNode:
    lat: float
    lon: float
    levels: tuple[RiskLevel, ...]


@dataclass(frozen=True, slots=True)
class Heatmap:
    spacing_deg: float
    nodes: tuple[HeatmapNode, ...]


@dataclass(frozen=True, slots=True)
class Plan:
    departure_at: datetime
    routes: tuple[PlannedRoute, ...]
    recommendation: Recommendation
    heatmap: Heatmap
    routes_complete: bool


@dataclass(frozen=True, slots=True)
class _Visit:
    """Where and when the truck passes a checkpoint."""

    mile: float
    point: LatLon
    eta: datetime


def plan_trip(request: TripRequest) -> Plan:
    fetch_routes: RouteProvider = import_string(settings.TRIPS_ROUTE_PROVIDER)
    fetch_hourly: ForecastProvider = import_string(settings.TRIPS_FORECAST_PROVIDER)
    departure, load_lb = request.departure_at, request.load_weight_lb

    found = fetch_routes(request.origin, request.destination, TRACTOR_TRAILER_LB + load_lb)
    paths = [RoutePath.from_shape(r.points, r.maneuvers) for r in found.routes[: len(ROUTE_IDS)]]
    visits = [_visits(path, departure, request.sample_interval_mi) for path in paths]
    grid = heatmap_grid(paths, max_nodes=HEATMAP_MAX_NODES)
    heatmap_times = [departure + hour * HOUR for hour in range(FORECAST_HOURS + 1)]

    points = [visit.point for route in visits for visit in route] + list(grid.nodes)
    last_arrival = max(route[-1].eta for route in visits)
    forecast = fetch_hourly(
        points,
        _floor_hour(departure),
        _ceil_hour(max(heatmap_times[-1], last_arrival)),
    )

    planned = [
        _plan_route(route_id, path, route_visits, departure, forecast, load_lb)
        for route_id, path, route_visits in zip(ROUTE_IDS, paths, visits, strict=False)
    ]
    heatmap_nodes = tuple(
        HeatmapNode(
            lat=node.lat,
            lon=node.lon,
            levels=tuple(assess(_weather(forecast, node, t), load_lb).level for t in heatmap_times),
        )
        for node in grid.nodes
    )
    return Plan(
        departure_at=departure,
        routes=tuple(route for route, _ in planned),
        recommendation=recommend([risk for _, risk in planned]),
        heatmap=Heatmap(spacing_deg=grid.spacing_deg, nodes=heatmap_nodes),
        routes_complete=found.complete,
    )


def _plan_route(
    route_id: str,
    path: RoutePath,
    visits: Sequence[_Visit],
    departure: datetime,
    forecast: Forecast,
    load_lb: int,
) -> tuple[PlannedRoute, RouteRisk]:
    weathers = [_weather(forecast, visit.point, visit.eta) for visit in visits]
    risks = [assess(weather, load_lb) for weather in weathers]
    route_risk = RouteRisk(
        route_id=route_id,
        miles_by_level=miles_by_level(
            [visit.mile for visit in visits], [risk.level for risk in risks], path.length_mi
        ),
        total_s=elapsed_s(path.drive_s),
    )
    route = PlannedRoute(
        id=route_id,
        polyline6=polyline.encode([(p.lat, p.lon) for p in path.points], 6),
        distance_mi=path.length_mi,
        driving_s=path.drive_s,
        total_s=route_risk.total_s,
        arrival_at=visits[-1].eta,
        checkpoints=tuple(
            Checkpoint(
                mile=visit.mile,
                lat=visit.point.lat,
                lon=visit.point.lon,
                eta=visit.eta,
                weather=weather,
                risk=CheckpointRisk.of(risk),
            )
            for visit, weather, risk in zip(visits, weathers, risks, strict=True)
        ),
        stops=tuple(_stop(path, stop, departure) for stop in stops_before(path.drive_s)),
        miles_by_level={
            _name(level): whole_miles(miles) for level, miles in route_risk.miles_by_level.items()
        },
        average_risk=risk_to_one_decimal(route_risk.average_risk),
        positions_by_hour=tuple(_position(path, hour) for hour in range(FORECAST_HOURS + 1)),
    )
    return route, route_risk


def _visits(path: RoutePath, departure: datetime, interval_mi: int) -> list[_Visit]:
    visits = []
    for mile in checkpoint_miles(path.length_mi, interval_mi):
        point, drive_s = path.at_mile(mile)
        visits.append(_Visit(mile, point, _eta(departure, drive_s)))
    return visits


def _stop(path: RoutePath, stop: Stop, departure: datetime) -> PlannedStop:
    point, mile = path.at_drive_s(stop.drive_s)
    starts_at = _eta(departure, stop.drive_s)
    return PlannedStop(
        kind=stop.kind,
        mile=mile,
        lat=point.lat,
        lon=point.lon,
        starts_at=starts_at,
        ends_at=starts_at + timedelta(seconds=stop.duration_s),
    )


def _position(path: RoutePath, hours_after_departure: int) -> tuple[float, float]:
    point, _ = path.at_drive_s(drive_s_at((hours_after_departure * HOUR).total_seconds()))
    return point.lat, point.lon


def _eta(departure: datetime, drive_s: float) -> datetime:
    return departure + timedelta(seconds=elapsed_s(drive_s))


def _weather(forecast: Forecast, point: LatLon, t: datetime) -> Weather:
    return forecast[point].at(t)


def _floor_hour(t: datetime) -> datetime:
    return t.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


def _ceil_hour(t: datetime) -> datetime:
    floor = _floor_hour(t)
    return floor if floor == t else floor + HOUR


def _name(level: RiskLevel) -> str:
    return level.name.lower()
