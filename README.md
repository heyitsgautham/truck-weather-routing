# Rigcast

Weather-aware truck routing.
Enter an origin, a destination, a departure time and a load weight, and Rigcast compares three truck routes by the weather the truck will actually drive into.

**Live app:** https://rigcast.vercel.app

React, TypeScript, Material UI and MapLibre on the front.
Django and Django REST Framework on the back.
Valhalla for truck routing, Open-Meteo for forecasts and Photon for place search, all without API keys.

## What a driver sees

1. They pick origin and destination from place suggestions, set the departure and load, and choose to sample weather every 10, 25 or 50 miles.
2. The map draws up to three routes with a shield callout each, like "B · 25 h 32 m", and a dot at every checkpoint coloured by risk.
3. A banner names the recommended route and the one fact that decided it, for example "Fewest Severe miles: 0 vs 25 on Route A."
4. Each route card shows distance, driving time, total time with required rest, arrival, and a strip coloured by risk mile by mile.
5. The selected route's checkpoint list gives mile, ETA, wind, rain, snow and level, plus the reason when a load rule raised it.
6. A scrubber at the bottom of the map runs 0 to 48 hours after departure.
   Dragging it recolours the corridor heatmap and moves a truck marker along each route to where that truck would be at that hour.
   It makes no network request.
7. When every route crosses No Travel weather, the banner turns red and says no route is safe at that departure time.

## How the logic works

All of it lives in pure functions under `backend/trips/domain/`, with no Django imports.

### Routes

Valhalla's truck costing is asked for the best route and two alternates, with the truck's gross weight, 35,000 lb of tractor and trailer plus the load, so it avoids weight-limited roads.
On short trips dominated by one interstate, Valhalla often returns a single route.
Dallas to Houston and Dallas to Oklahoma City both did.
Rigcast then asks again through a point to each side of the trip's midpoint, offset by 20% of the trip or 20 miles, whichever is more.
It keeps a detour only if no more than 80% of it runs within a mile of a route it already has.
Valhalla's own alternates share at most 73% by that measure, so the rule never throws away a real alternate.

### Checkpoints and ETAs

Checkpoints sit at mile 0, then every 10, 25 or 50 miles, then at the destination.
Driving time to each one comes from Valhalla's maneuver times, spread over each maneuver's distance.
ETAs follow solo-driver hours of service.
A 30-minute break comes after 8 hours of driving and a 10-hour rest after 11, and the map and list show where and when each stop happens.
The driver is assumed to start fresh.
The 14-hour window never binds in this model, and the weekly 60/70-hour limit is out of scope.

### Weather

Each checkpoint gets its own forecast at its own location, for the truck's ETA there.
Open-Meteo reports rain and snow at hour T as the total for the hour ending at T.
So a checkpoint reached at 14:20 reads the 15:00 value, while wind interpolates between 14:00 and 15:00.
Rain is `rain + showers`, and snow is `snowfall`, both in inches per hour.

### Risk

| Condition | Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- | --- |
| Wind | < 25 mph | 25 – 34 | 35 – 44 | 45 – 54 | ≥ 55 |
| Rain | < 0.10 in/hr | 0.10 – 0.25 | 0.25 – 0.50 | 0.50 – 1.00 | > 1.00 |
| Snow | < 0.5 in/hr | 0.5 – 1.0 | 1.0 – 2.0 | 2.0 – 3.0 | > 3.0 |

Each band includes its lower bound, so 25 mph is Moderate and 0.25 in/hr is High.
Rain at exactly 1.00 in/hr and snow at exactly 3.0 in/hr stay Severe, because No Travel starts strictly above them.
The load rules then raise the wind level.
Wind from 35 to 44 mph with more than 40,000 lb becomes Severe.
Wind from 45 to 54 mph with more than 30,000 lb becomes No Travel.
A checkpoint's level is the worst of wind, rain and snow.
Every band edge and load threshold has a test in `backend/trips/tests/test_risk.py`.

### Recommendation

Each checkpoint stands for half the road to each neighbour, so a route's miles per level add up to its length.
Routes are compared in this order:

1. Fewest No Travel miles. The brief leaves this out, but a route through a no-travel zone can't be the best one.
2. Fewest Severe miles.
3. Fewest High miles.
4. Lowest average risk, distance-weighted from 0 for Low to 4 for No Travel.
5. Shortest total time, rests included.

Miles compare as whole miles and average risk to one decimal, which is exactly what the API returns and the UI shows.
Time compares to the second, as the brief asks for the shortest time, and when the gap is under a minute the banner says so.
Any exposure counts as at least 1 mile, so a No Travel destination that covers only 0.2 miles still marks the route unsafe.
So the reason in the banner always holds on screen, and travel time can break a tie between routes that look the same.

### Heatmap

A lattice of forecast points covers a 30-mile corridor around the routes, at the finest spacing from 0.1° up that keeps it under 200 points.
Each point carries its risk level for every hour from 0 to 48 after departure, computed with the trip's load.
The browser draws one MapLibre heatmap layer per risk level.
Moving the scrubber changes only those layers' paint properties, so nothing is refetched and nothing in the panel re-renders.

## Decisions worth a number

- **One forecast request per plan.**
  Open-Meteo's free tier allows 600 calls a minute, and every location in a request counts as a call.
  A test POST with 601 locations returned 200 in 2.4 s, and the next request that minute got 429.
  So the limit charges calls per minute and does not cap request size.
  A plan's checkpoints and heatmap go in one request, and a big plan costs a one-minute cooldown, not a failure.
  A 429 becomes HTTP 503 with "Weather limit reached. Try again in a minute."
- **Caching.**
  Forecasts stay in Django's cache for 30 minutes, keyed by point rounded to 0.01° and by forecast window.
  Routes stay cached by place and gross weight.
  A re-plan only asks Open-Meteo for points it doesn't already hold for that window, such as the checkpoints of a new sampling interval.
  A load change also re-asks Valhalla, because the truck's gross weight changes, and if the routes come back the same, every forecast comes from cache.
  A route search that a Valhalla outage cut short is not cached, so planning again retries it, and the UI says when that happened.
- **Speed.**
  Without provider time, planning Dallas to Chicago at 10-mile spacing takes 37 ms with test routes and about 100 to 150 ms with Valhalla's real 11,000-point shapes.
  A cold real plan takes 3 to 4 s, almost all of it waiting on Valhalla and Open-Meteo.
- **The contract is generated, not hand-written.**
  The DRF serializers produce `openapi.yaml`, and the frontend's types are generated from it.
  CI fails if either drifts.

## Limits

- Valhalla's public server only routes trips whose ends are within 930 miles of each other in a straight line.
  Longer trips get a clear 422 message.
  A self-hosted Valhalla or a commercial router removes the limit.
- The free Open-Meteo tier is for non-commercial use and allows 10,000 calls a day.
  A paid key removes both limits.
- The hours-of-service model is a solo driver starting fresh, with no fuel or loading stops.

## Project layout

```
backend/
  trips/domain/       pure logic: risk, hours of service, route paths, weather, ranking, corridor, detours
  trips/providers/    Valhalla and Open-Meteo adapters, with caching
  trips/service.py    plans a trip from the providers and the domain
  trips/serializers.py, views.py   the API boundary
frontend/
  src/lib/            pure UI logic: formatting, verdict text, heatmap maths, geometry
  src/map/            MapLibre layers, popups and the forecast scrubber
  src/panel/          the form, route cards and checkpoint list
  e2e/                Playwright flows against fixtures the backend generates
openapi.yaml          the API contract
```

## Run it locally

You need Python 3.12 with [uv](https://docs.astral.sh/uv/), and Node 24 with pnpm.

```
cd backend
uv sync
DJANGO_DEBUG=1 uv run python manage.py runserver
```

```
cd frontend
pnpm install
pnpm dev
```

Open http://localhost:5173.
Vite proxies `/api` to Django on port 8000.

## Tests

```
cd backend
uv run pytest                      # domain and API tests, with fake providers
RUN_LIVE=1 uv run pytest -m live   # calls the real Valhalla and Open-Meteo
uv run ruff check . && uv run mypy .

cd frontend
pnpm test                          # unit tests for the pure logic
pnpm e2e                           # Playwright at 1440x900 and 390x844
pnpm typecheck && pnpm lint
```

After changing a serializer, regenerate the contract and the frontend types.

```
cd backend && uv run python manage.py spectacular --file ../openapi.yaml
cd frontend && pnpm gen:api
```

## Deploy

`vercel.json` deploys both halves as Vercel Services in one project.
`/api/*` goes to Django and everything else goes to the Vite build.
Set `DJANGO_SECRET_KEY` and `DJANGO_ALLOWED_HOSTS=.vercel.app` in the project's environment.
