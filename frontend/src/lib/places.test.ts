import { describe, expect, it } from "vitest";

import { parsePhoton, photonUrl, placeLabel } from "./places";

function feature(lon: number, lat: number, properties: Record<string, string>) {
  return { type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties };
}

const dallas = feature(-96.797, 32.7767, {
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
      { name: "Dallas", region: "Texas", lat: 32.7767, lon: -96.797 },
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

  it("drops duplicate labels, keeping the first", () => {
    expect(parsePhoton({ features: [dallas, dallas] })).toHaveLength(1);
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
