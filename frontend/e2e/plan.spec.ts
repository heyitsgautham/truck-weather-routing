import { expect, test, type Page } from "@playwright/test";

import type { PlanResponse } from "../src/api/types";
import photonJson from "./fixtures/photon.json" with { type: "json" };
import planJson from "./fixtures/plan.json" with { type: "json" };
import unsafePlanJson from "./fixtures/plan-unsafe.json" with { type: "json" };

// Both plan fixtures are written by the backend from its fake providers, so they follow the real contract.
// JSON imports widen enum strings to string, so the check compares them with the contract's enums widened.
type Json<T> = T extends string
  ? string
  : T extends (infer Item)[]
    ? Json<Item>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T;
const plan: Json<PlanResponse> = planJson;
const unsafePlan: Json<PlanResponse> = unsafePlanJson;

test.use({ video: "on" });

const PLAN_URL = "**/api/trips/plan";

function routeById(body: Json<PlanResponse>, id: string) {
  const route = body.routes.find((r) => r.id === id);
  if (route === undefined) throw new Error(`fixture has no route ${id}`);
  return route;
}

async function mockPhoton(page: Page) {
  await page.route("https://photon.komoot.io/api/**", async (route) => {
    const query = (new URL(route.request().url()).searchParams.get("q") ?? "").toLowerCase();
    const features = photonJson.features.filter((f) =>
      f.properties.name.toLowerCase().startsWith(query.slice(0, 4)),
    );
    await route.fulfill({ json: { ...photonJson, features } });
  });
}

async function mockPlan(page: Page, status: number, body: unknown) {
  await page.route(PLAN_URL, (route) => route.fulfill({ status, json: body }));
}

async function choosePlace(page: Page, field: "Origin" | "Destination", query: string) {
  await page.getByRole("combobox", { name: field }).fill(query);
  await page
    .getByRole("option", { name: new RegExp(query) })
    .first()
    .click();
}

async function planTrip(page: Page) {
  await page.goto("/");
  await choosePlace(page, "Origin", "Dallas");
  await choosePlace(page, "Destination", "Chicago");
  await page.getByLabel("Load weight (lb)").fill("42000");
  await page.getByRole("button", { name: "25 mi" }).click();
  await page.getByRole("button", { name: "Plan routes" }).click();
}

test.beforeEach(async ({ page }) => {
  await mockPhoton(page);
});

test("planning sends the trip and shows every route, the recommendation and its checkpoints", async ({
  page,
}) => {
  await mockPlan(page, 200, plan);
  const sent = page.waitForRequest(PLAN_URL);
  await planTrip(page);

  const body: unknown = (await sent).postDataJSON();
  expect(body).toMatchObject({
    origin: { lat: expect.closeTo(32.7767, 3), lon: expect.closeTo(-96.797, 3) },
    destination: { lat: expect.closeTo(41.8781, 3), lon: expect.closeTo(-87.6298, 3) },
    load_weight_lb: 42000,
    sample_interval_mi: 25,
  });

  for (const route of plan.routes) {
    await expect(page.getByTestId(`route-card-${route.id}`)).toBeVisible();
  }

  const recommended = routeById(plan, plan.recommendation.route_id);
  const recommendedCard = page.getByTestId(`route-card-${recommended.id}`);
  await expect(recommendedCard).toContainText("Recommended");
  await expect(recommendedCard).toContainText(`${Math.round(recommended.distance_mi)} mi`);
  await expect(page.getByRole("status")).toContainText(`Route ${recommended.id} recommended`);

  await expect(page.getByTestId("checkpoint-row")).toHaveCount(recommended.checkpoints.length);
  await expect(page.getByTestId("checkpoint-row").first()).toContainText("Mile 0");
  await expect(page.getByTestId("stop-row")).toHaveCount(recommended.stops.length);

  const other = plan.routes.find((r) => r.id !== recommended.id);
  if (other === undefined) throw new Error("fixture needs at least two routes");
  await page.getByTestId(`route-card-${other.id}`).click();
  await expect(page.getByTestId("checkpoint-row")).toHaveCount(other.checkpoints.length);

  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible();
});

test("the forecast slider moves through 48 hours without calling the server", async ({ page }) => {
  await mockPlan(page, 200, plan);
  await planTrip(page);
  await expect(page.getByTestId(`route-card-${plan.recommendation.route_id}`)).toBeVisible();

  const requestsAfterPlan: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/")) requestsAfterPlan.push(request.url());
  });

  const slider = page.getByRole("slider", { name: "Forecast hour" });
  await slider.focus();
  for (let i = 0; i < 6; i++) await slider.press("ArrowRight");
  await expect(page.getByTestId("forecast-label")).toContainText("+6 h");
  await slider.press("End");
  await expect(page.getByTestId("forecast-label")).toContainText("+48 h");

  expect(requestsAfterPlan).toEqual([]);
});

test("when every route crosses No Travel weather the driver is told no route is safe", async ({
  page,
}) => {
  await mockPlan(page, 200, unsafePlan);
  await planTrip(page);
  await expect(page.getByRole("status")).toContainText("No route is safe at this departure time");
});

test("a provider failure shows what failed and retry recovers", async ({ page }) => {
  let calls = 0;
  await page.route(PLAN_URL, async (route) => {
    calls += 1;
    if (calls === 1) {
      await route.fulfill({
        status: 502,
        json: { detail: "Routing service unavailable. Try again." },
      });
    } else {
      await route.fulfill({ status: 200, json: plan });
    }
  });
  await planTrip(page);

  await expect(page.getByRole("alert")).toContainText("Routing service unavailable");
  await expect(page.getByTestId(/^route-card-/)).toHaveCount(0);

  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId(`route-card-${plan.recommendation.route_id}`)).toBeVisible();
});

test("a validation error from the server appears with its field", async ({ page }) => {
  await mockPlan(page, 400, { departure_at: ["Departure must be within the next 7 days."] });
  await planTrip(page);
  await expect(page.getByText("Departure must be within the next 7 days.")).toBeVisible();
  await expect(page.getByTestId(/^route-card-/)).toHaveCount(0);
});
