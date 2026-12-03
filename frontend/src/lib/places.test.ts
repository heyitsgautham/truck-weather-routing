import { describe, expect, it } from "vitest";

import { parsePhoton, photonUrl, placeLabel } from "./places";

function feature(lon: number, lat: number, properties: Record<string, string | number>) {
  return { type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties };
}

function walmart(lon: number, properties: Record<string, string | number>) {
  return feature(lon, 32.8, { name: "Walmart", city: "Dallas", osm_key: "shop", ...properties });
}

const dallas = feature(-96.797, 32.7767, {
  osm_type: "R",
  osm_id: 6571629,
  name: "Dallas",
  state: "Texas",
  country: "United States",
  osm_key: "place",
  osm_value: "city",
});

describe("photonUrl", () => {
  it("asks for five English results", () => {
    const url = new URL(photonUrl("Dallas"));
    expect(url.origin + url.pathname).toBe("https://photon.komoot.io/api/");
    expect(url.searchParams.get("q")).toBe("Dallas");
    expect(url.searchParams.get("limit")).toBe("5");
    expect(url.searchParams.get("lang")).toBe("en");
  });
});

describe("parsePhoton", () => {
  it("reads a place with its region", () => {
    expect(parsePhoton({ type: "FeatureCollection", features: [dallas] })).toEqual([
      { id: "R6571629", name: "Dallas", region: "Texas", lat: 32.7767, lon: -96.797 },
    ]);
  });

  it("lists cities and towns before streets and buildings", () => {
    const street = feature(-96.8, 32.78, {
      name: "Dallas Parkway",
      city: "Plano",
      state: "Texas",
      osm_key: "highway",
      osm_value: "primary",
    });
    const town = feature(-79.1, 36.1, {
      name: "Dallas",
      state: "North Carolina",
      osm_key: "place",
      osm_value: "town",
    });
    const names = parsePhoton({ features: [street, dallas, town] }).map(placeLabel);
    expect(names).toEqual(["Dallas, Texas", "Dallas, North Carolina", "Dallas Parkway, Plano"]);
  });

  it("names an address by its street and number", () => {
    const address = feature(-96.8, 32.78, {
      housenumber: "2500",
      street: "Victory Avenue",
      city: "Dallas",
      state: "Texas",
      osm_key: "building",
      osm_value: "yes",
    });
    expect(parsePhoton({ features: [address] }).map(placeLabel)).toEqual([
      "2500 Victory Avenue, Dallas",
    ]);
  });

  it("lists one OSM object once, even when Photon gives it twice", () => {
    const again = feature(-96.7971, 32.7768, {
      osm_type: "R",
      osm_id: 6571629,
      name: "Dallas",
      state: "Texas",
    });
    expect(parsePhoton({ features: [dallas, again] })).toHaveLength(1);
  });

  it("keeps neighbouring addresses 43 m apart as two places", () => {
    const first = feature(-96.7701, 32.8301, {
      osm_type: "N",
      osm_id: 1,
      housenumber: "8555",
      street: "Greenville Avenue",
      city: "Dallas",
    });
    const second = feature(-96.7705, 32.8302, {
      osm_type: "N",
      osm_id: 2,
      housenumber: "8601",
      street: "Greenville Avenue",
      city: "Dallas",
    });
    expect(parsePhoton({ features: [first, second] })).toHaveLength(2);
  });

  it("falls back to exact coordinates when a result has no OSM identity", () => {
    const depot = { name: "Depot", city: "Dallas" };
    const same = [feature(-96.8, 32.8, depot), feature(-96.8, 32.8, depot)];
    const apart = [feature(-96.8, 32.8, depot), feature(-96.8001, 32.8, depot)];
    expect(parsePhoton({ features: same })).toHaveLength(1);
    expect(parsePhoton({ features: apart })).toHaveLength(2);
  });

  it("keeps distinct places that share a label and tells them apart by street", () => {
    const places = parsePhoton({
      features: [
        walmart(-96.75, { street: "Greenville Avenue" }),
        walmart(-96.87, { street: "Northwest Highway" }),
      ],
    });
    expect(places.map(placeLabel)).toEqual([
      "Walmart, Greenville Avenue, Dallas",
      "Walmart, Northwest Highway, Dallas",
    ]);
  });

  it("includes the house number, so two branches on one street read differently", () => {
    const places = parsePhoton({
      features: [
        walmart(-96.77, {
          osm_type: "W",
          osm_id: 10,
          housenumber: "8555",
          street: "Greenville Avenue",
        }),
        walmart(-96.76, {
          osm_type: "W",
          osm_id: 11,
          housenumber: "5310",
          street: "Greenville Avenue",
        }),
      ],
    });
    expect(places.map(placeLabel)).toEqual([
      "Walmart, 8555 Greenville Avenue, Dallas",
      "Walmart, 5310 Greenville Avenue, Dallas",
    ]);
  });

  it("falls back to the district when a shared label has no street", () => {
    const places = parsePhoton({
      features: [
        walmart(-96.71, { district: "Lake Highlands" }),
        walmart(-96.83, { district: "Oak Cliff" }),
      ],
    });
    expect(places.map(placeLabel)).toEqual([
      "Walmart, Lake Highlands, Dallas",
      "Walmart, Oak Cliff, Dallas",
    ]);
  });

  it("leaves a unique label alone even when a street is known", () => {
    const store = walmart(-96.75, { street: "Greenville Avenue" });
    expect(parsePhoton({ features: [store] }).map(placeLabel)).toEqual(["Walmart, Dallas"]);
  });

  it("uses the country when a state result has no smaller region", () => {
    const texas = feature(-99, 31, {
      name: "Texas",
      state: "Texas",
      country: "United States",
      osm_key: "place",
      osm_value: "state",
    });
    expect(parsePhoton({ features: [texas] }).map(placeLabel)).toEqual(["Texas, United States"]);
  });

  it("rejects a body that is not a feature collection", () => {
    expect(() => parsePhoton({ message: "rate limited" })).toThrow();
  });
});
