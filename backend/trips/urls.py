from django.urls import path

from trips.views import PlanTripView

urlpatterns = [
    path("trips/plan", PlanTripView.as_view(), name="plan-trip"),
]
