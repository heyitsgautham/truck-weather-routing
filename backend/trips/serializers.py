from datetime import datetime, timedelta
from typing import Any

from django.utils import timezone
from rest_framework import serializers

from trips.domain.geo import LatLon, haversine_mi

RISK_LEVELS = ("low", "moderate", "high", "severe", "no_travel")
STOP_KINDS = ("break", "off_duty")
DECIDING_FACTORS = (
    "only_route",
    "no_travel_miles",
    "severe_miles",
    "high_miles",
    "average_risk",
    "travel_time",
    "tie",
)
SAMPLE_INTERVALS_MI = (10, 25, 50)
MAX_LOAD_LB = 80_000
DEPARTURE_GRACE = timedelta(hours=1)
DEPARTURE_HORIZON = timedelta(days=7)
# About the 4-decimal precision the router receives.
SAME_PLACE_MI = 0.01


class PointSerializer(serializers.Serializer[Any]):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)


class OffsetDateTimeField(serializers.DateTimeField):
    """Rejects times without a UTC offset instead of guessing the server's zone."""

    default_error_messages = {  # noqa: RUF012
        "naive": "Include a UTC offset, for example 2026-12-04T08:00:00-06:00.",
    }

    def enforce_timezone(self, value: datetime) -> datetime:
        if timezone.is_naive(value):
            self.fail("naive")
        return super().enforce_timezone(value)


class PlanRequestSerializer(serializers.Serializer[Any]):
    origin = PointSerializer()
    destination = PointSerializer()
    departure_at = OffsetDateTimeField(
        help_text="ISO 8601 with a UTC offset, between an hour ago and 7 days ahead."
    )
    load_weight_lb = serializers.IntegerField(min_value=0, max_value=MAX_LOAD_LB)
    sample_interval_mi = serializers.ChoiceField(choices=SAMPLE_INTERVALS_MI)

    def validate_departure_at(self, value: datetime) -> datetime:
        now = timezone.now()
        if value < now - DEPARTURE_GRACE:
            raise serializers.ValidationError("Departure can't be more than an hour in the past.")
        if value > now + DEPARTURE_HORIZON:
            raise serializers.ValidationError("Departure must be within the next 7 days.")
        return value

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        origin, destination = LatLon(**attrs["origin"]), LatLon(**attrs["destination"])
        if haversine_mi(origin, destination) < SAME_PLACE_MI:
            raise serializers.ValidationError(
                {"destination": ["Origin and destination are the same place."]}
            )
        return attrs


class WeatherSerializer(serializers.Serializer[Any]):
    wind_mph = serializers.FloatField()
    rain_in_per_hr = serializers.FloatField()
    snow_in_per_hr = serializers.FloatField()


class RiskSerializer(serializers.Serializer[Any]):
    level = serializers.ChoiceField(choices=RISK_LEVELS)
    wind = serializers.ChoiceField(choices=RISK_LEVELS)
    rain = serializers.ChoiceField(choices=RISK_LEVELS)
    snow = serializers.ChoiceField(choices=RISK_LEVELS)
    load_escalated = serializers.BooleanField(
        help_text="A load rule raised the wind level above what the wind alone gives."
    )


class CheckpointSerializer(serializers.Serializer[Any]):
    mile = serializers.FloatField()
    lat = serializers.FloatField()
    lon = serializers.FloatField()
    eta = serializers.DateTimeField()
    weather = WeatherSerializer()
    risk = RiskSerializer()


class StopSerializer(serializers.Serializer[Any]):
    kind = serializers.ChoiceField(choices=STOP_KINDS)
    mile = serializers.FloatField()
    lat = serializers.FloatField()
    lon = serializers.FloatField()
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()


class MilesByLevelSerializer(serializers.Serializer[Any]):
    """Whole miles per risk level, the same values the recommendation compares."""

    low = serializers.IntegerField()
    moderate = serializers.IntegerField()
    high = serializers.IntegerField()
    severe = serializers.IntegerField()
    no_travel = serializers.IntegerField()


class RouteSerializer(serializers.Serializer[Any]):
    id = serializers.CharField()
    polyline6 = serializers.CharField(help_text="Route shape, Google polyline at precision 6.")
    distance_mi = serializers.FloatField()
    driving_s = serializers.FloatField()
    total_s = serializers.FloatField(help_text="Driving time plus hours-of-service stops.")
    arrival_at = serializers.DateTimeField()
    checkpoints = CheckpointSerializer(many=True)
    stops = StopSerializer(many=True)
    miles_by_level = MilesByLevelSerializer()
    average_risk = serializers.FloatField(
        help_text="Distance-weighted mean level, 0 Low to 4 No Travel, to one decimal."
    )
    positions_by_hour = serializers.ListField(
        child=serializers.ListField(child=serializers.FloatField(), min_length=2, max_length=2),
        help_text="[lat, lon] of the truck at each hour 0 to 48 after departure.",
    )


class RecommendationSerializer(serializers.Serializer[Any]):
    route_id = serializers.CharField()
    deciding_factor = serializers.ChoiceField(choices=DECIDING_FACTORS)
    runner_up_id = serializers.CharField(allow_null=True)


class HeatmapNodeSerializer(serializers.Serializer[Any]):
    lat = serializers.FloatField()
    lon = serializers.FloatField()
    levels = serializers.ListField(
        child=serializers.IntegerField(min_value=0, max_value=4),
        help_text="Risk level index (0 Low to 4 No Travel) at each hour 0 to 48 after departure.",
    )


class HeatmapSerializer(serializers.Serializer[Any]):
    spacing_deg = serializers.FloatField()
    nodes = HeatmapNodeSerializer(many=True)


class PlanSerializer(serializers.Serializer[Any]):
    departure_at = serializers.DateTimeField()
    routes = RouteSerializer(many=True)
    recommendation = RecommendationSerializer()
    heatmap = HeatmapSerializer()
    routes_complete = serializers.BooleanField(
        help_text="False when a routing outage cut the search for alternate routes short. "
        "Planning again retries it."
    )


class ErrorSerializer(serializers.Serializer[Any]):
    detail = serializers.CharField()
