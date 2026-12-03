import logging

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from trips.domain.geo import LatLon
from trips.providers.base import NoRouteError, ProviderUnavailableError, RateLimitedError
from trips.serializers import ErrorSerializer, PlanRequestSerializer, PlanSerializer
from trips.service import TripRequest, plan_trip

logger = logging.getLogger(__name__)


class PlanTripView(APIView):
    @extend_schema(
        operation_id="plan_trip",
        request=PlanRequestSerializer,
        responses={
            200: PlanSerializer,
            400: OpenApiResponse(description="Invalid input. Errors are keyed by field name."),
            422: ErrorSerializer,
            502: ErrorSerializer,
            503: ErrorSerializer,
        },
    )
    def post(self, request: Request) -> Response:
        params = PlanRequestSerializer(data=request.data)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        trip = TripRequest(
            origin=LatLon(**data["origin"]),
            destination=LatLon(**data["destination"]),
            departure_at=data["departure_at"],
            load_weight_lb=data["load_weight_lb"],
            sample_interval_mi=data["sample_interval_mi"],
        )
        try:
            plan = plan_trip(trip)
        except NoRouteError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        except RateLimitedError:
            logger.warning("weather provider rate limit hit")
            return Response(
                {"detail": "Weather limit reached. Try again in a minute."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except ProviderUnavailableError as exc:
            logger.exception("provider unavailable")
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        return Response(PlanSerializer(plan).data)
