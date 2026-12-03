import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classifyFacility,
  distanceInMeters,
  normalizeNearbyFacilities,
  SEARCH_RADIUS_METERS
} from "../nearby-care.js";

const origin = { latitude: 28.6139, longitude: 77.209 };

function latitudeAtDistance(meters) {
  return origin.latitude + meters / 6371000 * 180 / Math.PI;
}

test("classifies hospitals, clinics, and diagnostic laboratories", () => {
  assert.equal(classifyFacility({ amenity: "hospital" }), "hospitals");
  assert.equal(classifyFacility({ healthcare: "clinic" }), "clinics");
  assert.equal(classifyFacility({ healthcare: "diagnostic_lab" }), "labs");
  assert.equal(classifyFacility({ shop: "chemist" }), null);
});

test("calculates distance from the search point in meters", () => {
  assert.ok(Math.abs(distanceInMeters(origin, { latitude: latitudeAtDistance(2500), longitude: origin.longitude }) - 2500) < 1);
});

test("includes mapped facilities at 4 km and excludes those beyond it", () => {
  const facilities = normalizeNearbyFacilities([
    { type: "node", id: 1, lat: latitudeAtDistance(3999), lon: origin.longitude, tags: { amenity: "hospital", name: "Within radius" } },
    { type: "node", id: 2, lat: latitudeAtDistance(4001), lon: origin.longitude, tags: { amenity: "hospital", name: "Outside" } }
  ], origin);

  assert.equal(facilities.hospitals.length, 1);
  assert.equal(facilities.hospitals[0].name, "Within radius");
  assert.equal(facilities.hospitals[0].distanceMeters <= SEARCH_RADIUS_METERS, true);
});

test("uses way center coordinates, groups facilities, sorts by distance, and removes duplicates", () => {
  const facilities = normalizeNearbyFacilities([
    { type: "way", id: 3, center: { lat: latitudeAtDistance(3000), lon: origin.longitude }, tags: { amenity: "clinic", name: "Farther clinic" } },
    { type: "node", id: 4, lat: latitudeAtDistance(1000), lon: origin.longitude, tags: { amenity: "clinic", name: "Nearby clinic" } },
    { type: "node", id: 4, lat: latitudeAtDistance(1000), lon: origin.longitude, tags: { amenity: "clinic", name: "Nearby clinic" } },
    { type: "node", id: 5, tags: { amenity: "hospital" } }
  ], origin);

  assert.deepEqual(facilities.clinics.map((facility) => facility.name), ["Nearby clinic", "Farther clinic"]);
  assert.equal(facilities.hospitals.length, 0);
});
