export const SEARCH_RADIUS_METERS = 4000;

const EARTH_RADIUS_METERS = 6371000;

export function classifyFacility(tags = {}) {
  const healthcare = (tags.healthcare ?? "").toLowerCase();
  const amenity = (tags.amenity ?? "").toLowerCase();
  const specialty = (tags["healthcare:speciality"] ?? "").toLowerCase();

  if (
    ["laboratory", "diagnostic_lab", "medical_lab", "lab"].includes(healthcare)
    || amenity === "laboratory"
    || /\b(lab|laboratory|blood test|diagnostic|pathology)\b/.test(specialty)
  ) return "labs";

  if (amenity === "hospital" || healthcare === "hospital") return "hospitals";
  if (
    ["clinic", "doctors"].includes(amenity)
    || ["clinic", "doctor", "doctors"].includes(healthcare)
  ) return "clinics";

  return null;
}

function getCoordinates(element) {
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

export function distanceInMeters(from, to) {
  const toRadians = (degrees) => degrees * Math.PI / 180;
  const latitudeDifference = toRadians(to.latitude - from.latitude);
  const longitudeDifference = toRadians(to.longitude - from.longitude);
  const fromLatitude = toRadians(from.latitude);
  const toLatitude = toRadians(to.latitude);
  const haversine = Math.sin(latitudeDifference / 2) ** 2
    + Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(longitudeDifference / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(haversine));
}

const weekdayNames = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function is24HourFacility(openingHours = "") {
  return /^\s*24\/7\s*$/.test(openingHours)
    || /\b24\s*(hours?|hrs?)\b/i.test(openingHours);
}

export function isFacilityOpen(openingHours = "", now = new Date()) {
  if (!openingHours) return null;
  if (/^24\/7$/i.test(openingHours.trim()) || /\balways open\b/i.test(openingHours)) return true;
  const day = weekdayNames[now.getDay()];
  const minutes = now.getHours() * 60 + now.getMinutes();
  for (const clause of openingHours.split(";")) {
    const match = clause.trim().match(/^([^0-9]+)?\s*((?:\d{1,2}:\d{2}(?:-\d{1,2}:\d{2})(?:,\d{1,2}:\d{2}-\d{1,2}:\d{2})*))\s*$/);
    if (!match) continue;
    const dayPart = (match[1] ?? "").trim();
    if (dayPart && dayPart !== "off" && !dayPart.includes(day)) {
      const range = dayPart.match(/^([A-Z][a-z])-([A-Z][a-z])$/);
      if (!range) continue;
      const start = weekdayNames.indexOf(range[1]);
      const end = weekdayNames.indexOf(range[2]);
      const current = now.getDay();
      if (start < 0 || end < 0 || (start <= end ? current < start || current > end : current < start && current > end)) continue;
    }
    for (const range of match[2].split(",")) {
      const [startText, endText] = range.split("-");
      if (!startText || !endText) continue;
      const toMinutes = (text) => {
        const [hours, mins] = text.trim().split(":").map(Number);
        return hours * 60 + mins;
      };
      const start = toMinutes(startText);
      const end = toMinutes(endText);
      if (start <= end ? minutes >= start && minutes <= end : minutes >= start || minutes <= end) return true;
    }
  }
  return false;
}

function getSpecialties(tags = {}) {
  const value = tags["healthcare:speciality"] ?? tags.speciality ?? "";
  return value
    .split(/[;,]/)
    .map((specialty) => specialty.trim().toLowerCase())
    .filter(Boolean);
}

function getVerifiedAt(element, tags) {
  const candidates = [
    tags.check_date,
    tags["check_date:opening_hours"],
    tags["survey:date"],
    tags["source:date"],
    element.timestamp
  ].filter(Boolean);
  const valid = candidates
    .map((value) => new Date(value))
    .filter((date) => !Number.isNaN(date.getTime()))
    .sort((first, second) => second.getTime() - first.getTime());
  return valid[0]?.toISOString() ?? "";
}

function getAddress(tags) {
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  return [
    street,
    tags["addr:suburb"],
    tags["addr:city"] ?? tags["addr:town"] ?? tags["addr:village"],
    tags["addr:postcode"]
  ].filter(Boolean).join(", ");
}

function getWebsite(tags) {
  const value = tags.website ?? tags["contact:website"];
  if (!value) return "";
  try {
    const url = new URL(value.startsWith("www.") ? `https://${value}` : value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

export function normalizeNearbyFacilities(elements, origin, radiusMeters = SEARCH_RADIUS_METERS) {
  const facilities = { hospitals: [], clinics: [], labs: [] };
  const seen = new Set();

  for (const element of elements) {
    const category = classifyFacility(element.tags);
    const coordinates = getCoordinates(element);
    if (!category || !coordinates) continue;

    const distanceMeters = distanceInMeters(origin, coordinates);
    if (distanceMeters > radiusMeters) continue;

    const id = `${element.type}/${element.id}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const tags = element.tags ?? {};
    facilities[category].push({
      id,
      name: tags.name ?? tags["name:en"] ?? tags.brand ?? tags.operator ?? "Unnamed facility",
      address: getAddress(tags),
      phone: tags.phone ?? tags["contact:phone"] ?? "",
      openingHours: tags.opening_hours ?? "",
      is24Hours: is24HourFacility(tags.opening_hours ?? ""),
      isOpenNow: isFacilityOpen(tags.opening_hours ?? ""),
      isEmergency: tags.emergency === "yes"
        || ["hospital", "clinic"].includes((tags["healthcare"] ?? "").toLowerCase())
          && String(tags.emergency ?? "").toLowerCase() === "yes",
      specialties: getSpecialties(tags),
      verifiedAt: getVerifiedAt(element, tags),
      website: getWebsite(tags),
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      distanceMeters
    });
  }

  for (const items of Object.values(facilities)) {
    items.sort((first, second) => first.distanceMeters - second.distanceMeters);
  }
  return facilities;
}
