import { z } from "zod/mini";

export type Place = { id: string; name: string; region: string | null; lat: number; lon: number };

export function photonUrl(query: string): string {
  const params = new URLSearchParams({ q: query, limit: "5", lang: "en" });
  return `https://photon.komoot.io/api/?${params}`;
}

const photonResponse = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({
        name: z.optional(z.string()),
        housenumber: z.optional(z.string()),
        street: z.optional(z.string()),
        district: z.optional(z.string()),
        city: z.optional(z.string()),
        state: z.optional(z.string()),
        country: z.optional(z.string()),
        osm_type: z.optional(z.string()),
        osm_id: z.optional(z.number()),
        osm_key: z.optional(z.string()),
        osm_value: z.optional(z.string()),
      }),
    }),
  ),
});

type PhotonProperties = z.infer<typeof photonResponse>["features"][number]["properties"];

// Trips start and end in cities and towns far more often than at a street address.
function rank({ osm_key, osm_value }: PhotonProperties): number {
  if (osm_key !== "place") return 2;
  return osm_value === "city" || osm_value === "town" ? 0 : 1;
}

function nameOf({ name, housenumber, street }: PhotonProperties): string | undefined {
  if (name !== undefined) return name;
  if (street === undefined) return undefined;
  return housenumber === undefined ? street : `${housenumber} ${street}`;
}

export function placeLabel(place: Place): string {
  return place.region === null ? place.name : `${place.name}, ${place.region}`;
}

// Photon can list one OSM object twice and two objects under one name. OSM's own identity
// tells them apart, and exact coordinates stand in when a result has none.
function idOf({ osm_type, osm_id }: PhotonProperties, [lon, lat]: [number, number]): string {
  return osm_type === undefined || osm_id === undefined ? `${lat},${lon}` : `${osm_type}${osm_id}`;
}

export function parsePhoton(body: unknown): Place[] {
  const ranked = photonResponse
    .parse(body)
    .features.map(({ geometry, properties }) => ({ geometry, properties, rank: rank(properties) }))
    .toSorted((a, b) => a.rank - b.rank);
  const places = new Map<string, { place: Place; detail: string | undefined }>();
  for (const { geometry, properties } of ranked) {
    const name = nameOf(properties);
    const id = idOf(properties, geometry.coordinates);
    if (name === undefined || places.has(id)) continue;
    const { city, state, country, housenumber, street, district } = properties;
    const region = [city, state, country].find((each) => each !== undefined && each !== name);
    const [lon, lat] = geometry.coordinates;
    const address =
      street === undefined || housenumber === undefined ? street : `${housenumber} ${street}`;
    const detail = [address, district].find((each) => each !== undefined && !name.includes(each));
    places.set(id, { place: { id, name, region: region ?? null, lat, lon }, detail });
  }
  const labelCount = new Map<string, number>();
  for (const { place } of places.values()) {
    labelCount.set(placeLabel(place), (labelCount.get(placeLabel(place)) ?? 0) + 1);
  }
  return [...places.values()].map(({ place, detail }) => {
    if (detail === undefined || labelCount.get(placeLabel(place)) === 1) return place;
    return { ...place, region: place.region === null ? detail : `${detail}, ${place.region}` };
  });
}
