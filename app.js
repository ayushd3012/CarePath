import {
  normalizeNearbyFacilities,
  SEARCH_RADIUS_METERS
} from "./nearby-care.js";
import { getGuidance, TRIAGE_SAFETY_NOTE } from "./triage.js";

const symptomForm = document.querySelector("#symptom-form");
const personalForm = document.querySelector("#personal-form");
const symptomsInput = document.querySelector("#symptoms");
const durationInput = document.querySelector("#duration");
const severityInput = document.querySelector("#severity");
const medicationsInput = document.querySelector("#medications");
const allergiesInput = document.querySelector("#allergies");
const results = document.querySelector("#results");
const formError = document.querySelector("#form-error");
const backToDetailsButton = document.querySelector("#back-to-details");
const storagePanel = document.querySelector("#storage-panel");
const storageMessage = document.querySelector("#storage-message");
const demoModeButton = document.querySelector("#demo-mode");
const storageError = document.querySelector("#storage-error");
const storageNotice = document.querySelector("#storage-notice");
const consentCopy = document.querySelector("#consent-copy");
const privacyAcknowledgement = document.querySelector("#privacy-acknowledgement");
const intakeFields = document.querySelector("#intake-fields");
const continueButton = document.querySelector("#continue-to-symptoms");
const privacyNote = document.querySelector(".privacy-note");
let localStorageReady = false;
let demoMode = false;

function makeList(items) {
  const list = document.createElement("ul");
  for (const item of items) {
    const entry = document.createElement("li");
    entry.textContent = item;
    list.append(entry);
  }
  return list;
}

function showGuidance(guidance, savedRecordId = null, carePlan = {}) {
  results.replaceChildren();

  const header = document.createElement("div");
  header.className = "result-header";
  const badge = document.createElement("span");
  badge.className = `result-badge ${guidance.level === "routine" ? "" : guidance.level}`;
  badge.setAttribute("aria-hidden", "true");
  badge.textContent = guidance.level === "urgent" ? "!" : guidance.level === "soon" ? "↗" : "✓";
  const heading = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = guidance.title;
  title.id = "guidance-title";
  title.tabIndex = -1;
  const summary = document.createElement("p");
  summary.textContent = guidance.summary;
  heading.append(title, summary);
  header.append(badge, heading);

  const columns = document.createElement("div");
  columns.className = "result-columns";
  const actionsPanel = document.createElement("div");
  actionsPanel.className = "result-panel";
  const actionsTitle = document.createElement("h4");
  actionsTitle.textContent = "What you can do";
  actionsPanel.append(actionsTitle, makeList(guidance.actions));
  const testsPanel = document.createElement("div");
  testsPanel.className = "result-panel";
  const testsTitle = document.createElement("h4");
  testsTitle.textContent = "About tests";
  testsPanel.append(testsTitle, makeList(guidance.tests));
  columns.append(actionsPanel, testsPanel);

  const carePlanPanel = document.createElement("div");
  carePlanPanel.className = "care-plan-summary";
  const carePlanTitle = document.createElement("h4");
  carePlanTitle.textContent = "Your care-plan summary";
  const details = document.createElement("dl");
  const planFields = [
    ["Symptoms", carePlan.symptoms],
    ["Duration", carePlan.durationLabel],
    ["Severity", carePlan.severityLabel],
    ["Current medicines", carePlan.medications || "Not provided"],
    ["Known allergies", carePlan.allergies || "Not provided"],
    ["Emergency screen", carePlan.emergencyScreen || "No emergency signs selected"]
  ];
  for (const [label, value] of planFields) {
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value;
    details.append(term, description);
  }
  const questionsTitle = document.createElement("h5");
  questionsTitle.textContent = "Questions for a healthcare professional";
  carePlanPanel.append(
    carePlanTitle,
    details,
    questionsTitle,
    makeList([
      "Could these symptoms have a serious or urgent cause?",
      "Is an examination or test needed, and what are the next steps?",
      "Do any medicines or allergies change the options to consider?"
    ])
  );

  const disclaimer = document.createElement("p");
  disclaimer.className = "result-disclaimer";
  disclaimer.textContent = TRIAGE_SAFETY_NOTE;
  const emergencyLink = document.createElement("a");
  emergencyLink.href = "emergency.html";
  emergencyLink.textContent = " Read emergency guidance.";
  disclaimer.append(emergencyLink);
  const saveStatus = document.createElement("p");
  saveStatus.className = savedRecordId ? "saved-confirmation" : "prototype-confirmation";
  const unsavedMessage = demoMode
    ? "This check-in was not saved. It stayed only in this page session because you chose unsaved demo mode."
    : "This check-in was not saved. Local SQLite is unavailable; this guidance is only for this page session.";
  if (savedRecordId) {
    saveStatus.textContent = `Saved on this computer as local record ${savedRecordId}. It will be deleted after 30 days. `;
    const recordsAnchor = document.createElement("a");
    recordsAnchor.href = "records.html";
    recordsAnchor.textContent = "Open the local records viewer.";
    saveStatus.append(recordsAnchor);
  } else {
    saveStatus.textContent = unsavedMessage;
  }
  const clearButton = document.createElement("button");
  clearButton.className = "clear-button";
  clearButton.type = "button";
  clearButton.dataset.action = "clear-check-in";
  clearButton.textContent = "Clear form entries";
  const printButton = document.createElement("button");
  printButton.className = "primary-button care-plan-print no-print";
  printButton.type = "button";
  printButton.textContent = "Print / save care plan";
  printButton.addEventListener("click", () => window.print());
  results.append(header, columns, carePlanPanel, disclaimer, saveStatus, printButton, clearButton);
  results.hidden = false;
  results.scrollIntoView({ behavior: "smooth", block: "nearest" });
  title.focus({ preventScroll: true });
}

function setStorageError(message) {
  if (!storageError) return;
  storageError.textContent = message;
  storageError.hidden = !message;
}

function setPersonalFieldsRequired(required) {
  personalForm.elements.preferredName.required = required;
  personalForm.elements.age.required = required;
}

function setStorageConsentCopy(storageMode) {
  if (!storageNotice || !consentCopy) return;
  const heading = document.createElement("strong");
  if (storageMode === "local") {
    setPersonalFieldsRequired(true);
    heading.textContent = "Your check-in will be saved on this computer.";
    storageNotice.replaceChildren(
      heading,
      document.createTextNode(" Your name, exact age, symptoms, medicines, allergies, and any optional gender identity you provide will be stored in a local SQLite database on this computer for 30 days. Anyone with the admin credentials can view them. Browser and server logs may contain request metadata, but submissions are not sent to an external service.")
    );
    storageNotice.classList.add("secure-storage-notice");
    consentCopy.textContent = "I consent to save my name, exact age, symptoms, medicines, allergies, and any optional gender identity I provide on this computer for 30 days. I understand that the local administrator can view the record and delete it sooner.";
    const submitButton = symptomForm.querySelector('button[type="submit"]');
    submitButton.textContent = "Save locally & get guidance →";
    if (privacyNote) privacyNote.textContent = "Stored on this computer after consent";
  } else {
    setPersonalFieldsRequired(false);
    heading.textContent = "Prototype: nothing is saved.";
    storageNotice.replaceChildren(
      heading,
      document.createTextNode(" Your check-in stays in this page session and is not sent or saved. Name, exact age, and gender identity are optional in demo mode. Don’t enter real patient information.")
    );
    storageNotice.classList.remove("secure-storage-notice");
    consentCopy.textContent = "I understand demo mode does not save or send my check-in. I can leave personal details blank.";
    const submitButton = symptomForm.querySelector('button[type="submit"]');
    submitButton.textContent = "Get guidance →";
    if (privacyNote) privacyNote.textContent = "Not stored or sent anywhere";
  }
}

function startDemoMode() {
  demoMode = true;
  setStorageConsentCopy("demo");
  storageMessage.textContent = "Unsaved demo mode. This check-in stays in this page session and will not be sent to a database.";
  demoModeButton.hidden = true;
  personalForm.hidden = false;
  symptomForm.hidden = true;
  privacyAcknowledgement.checked = false;
  intakeFields.disabled = true;
  continueButton.disabled = true;
}

function resetFormEntries() {
  personalForm.reset();
  symptomForm.reset();
  results.hidden = true;
  symptomForm.hidden = true;
  personalForm.hidden = false;
  formError.hidden = true;
  privacyAcknowledgement.checked = false;
  intakeFields.disabled = true;
  continueButton.disabled = true;
  document.querySelector("#preferred-name").focus();
}

async function initializeStorage() {
  if (!storagePanel || !personalForm || !symptomForm) return;

  try {
    const response = await fetch("/api/local/status", { cache: "no-store" });
    const status = await response.json();
    if (!response.ok || status.storage !== "local-sqlite" || status.localOnly !== true) {
      throw new Error(status.error ?? "The local SQLite service is unavailable.");
    }
    localStorageReady = true;
    storageMessage.textContent = "Local SQLite is active. Consented check-ins are stored only on this computer and deleted after 30 days.";
    demoModeButton.textContent = "Continue without saving";
    demoModeButton.hidden = false;
    personalForm.hidden = false;
    setStorageConsentCopy("local");
    return;
  } catch (error) {
    localStorageReady = false;
    storageMessage.textContent = "Local SQLite is unavailable. Check-ins cannot be saved; you can continue in unsaved demo mode.";
    setStorageError(`Checking local storage failed: ${error.message}`);
  }
  demoModeButton.hidden = false;
  setStorageConsentCopy("demo");
}

demoModeButton?.addEventListener("click", startDemoMode);

if (personalForm && symptomForm) {
  personalForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (localStorageReady && !demoMode && !privacyAcknowledgement.checked) {
      setStorageError("Agree to the local 30-day storage notice before continuing.");
      return;
    }
    personalForm.hidden = true;
    symptomForm.hidden = false;
    symptomsInput.focus();
  });
}

if (symptomForm) {
  symptomForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const symptoms = symptomsInput.value.trim();
    if (!symptoms) {
      formError.hidden = false;
      symptomsInput.focus();
      return;
    }
    formError.hidden = true;
    const medications = medicationsInput?.value.trim() ?? "";
    const allergies = allergiesInput?.value.trim() ?? "";
    const durationLabels = {
      today: "Started today",
      "few-days": "A few days",
      week: "About a week",
      longer: "More than a week",
      unsure: "Not sure"
    };
    const severityLabels = {
      mild: "Mild — manageable",
      moderate: "Moderate — affecting my day",
      severe: "Severe — hard to manage"
    };
    const carePlan = {
      symptoms,
      durationLabel: durationLabels[durationInput.value],
      severityLabel: severityLabels[severityInput.value],
      medications,
      allergies,
      emergencyScreen: "No emergency signs selected"
    };
    const emergencyScreen = {
      breathing: personalForm.ownerDocument.querySelector('[name="emergency-breathing"]')?.checked || false,
      bleeding: personalForm.ownerDocument.querySelector('[name="emergency-bleeding"]')?.checked || false,
      pregnancy: personalForm.ownerDocument.querySelector('[name="emergency-pregnancy"]')?.checked || false,
      vulnerable: personalForm.ownerDocument.querySelector('[name="emergency-vulnerable"]')?.checked || false,
      neurologic: personalForm.ownerDocument.querySelector('[name="emergency-neurologic"]')?.checked || false,
      now: personalForm.ownerDocument.querySelector('[name="emergency-now"]')?.checked || false
    };
    const selectedEmergencySigns = Object.entries(emergencyScreen)
      .filter(([, selected]) => selected)
      .map(([name]) => name);
    if (selectedEmergencySigns.length) {
      carePlan.emergencyScreen = `Selected: ${selectedEmergencySigns.join(", ")}`;
    }
    const guidance = getGuidance(symptoms, durationInput.value, severityInput.value, medications, allergies, emergencyScreen);
    if (localStorageReady && !demoMode) {
      if (!privacyAcknowledgement.checked) {
        setStorageError("Your local storage consent is required before saving this check-in.");
        return;
      }
      const submitButton = symptomForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      setStorageError("");
      try {
        const response = await fetch("/api/local/intakes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            consent: true,
            preferredName: personalForm.elements.preferredName.value,
            age: Number(personalForm.elements.age.value),
            gender: personalForm.elements.gender.value,
            medications,
            allergies,
            symptoms,
            duration: durationInput.value,
            severity: severityInput.value
          })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "The local database rejected the check-in.");
        showGuidance(guidance, result.id, carePlan);
      } catch (error) {
        setStorageError(`Saving locally failed. ${error.message}`);
      } finally {
        submitButton.disabled = false;
      }
      return;
    }
    showGuidance(guidance, null, carePlan);
  });

  symptomsInput.addEventListener("input", () => {
    if (symptomsInput.value.trim()) formError.hidden = true;
  });
}

backToDetailsButton?.addEventListener("click", () => {
  results.hidden = true;
  symptomForm.hidden = true;
  personalForm.hidden = false;
  document.querySelector("#preferred-name").focus();
});

results?.addEventListener("click", (event) => {
  if (!event.target.closest('[data-action="clear-check-in"]')) return;
  resetFormEntries();
});

privacyAcknowledgement?.addEventListener("change", () => {
  intakeFields.disabled = !privacyAcknowledgement.checked;
  continueButton.disabled = !privacyAcknowledgement.checked;
});

initializeStorage();

const locationInput = document.querySelector("#location");
const locationStatus = document.querySelector("#location-status");
const useLocationButton = document.querySelector("#use-location");
const locationSearchForm = document.querySelector("#location-search-form");
const searchNearbyButton = document.querySelector("#search-nearby");
const nearbyResults = document.querySelector("#nearby-results");
const nearbyResultsTitle = document.querySelector("#nearby-results-title");
const nearbyResultsList = document.querySelector("#nearby-results-list");
const nearbyMapContainer = document.querySelector("#nearby-map-container");
const nearbyMap = document.querySelector("#nearby-map");
const nearbyFilterButtons = document.querySelectorAll(".nearby-filter");
const nearbyServiceButtons = document.querySelectorAll(".nearby-service-filter");
const specialtyFilter = document.querySelector("#specialty-filter");
if (locationInput && locationStatus && useLocationButton && locationSearchForm && nearbyResultsList && nearbyMapContainer && nearbyMap) {
  const geocodeCache = new Map();
  const nearbyCache = new Map();
  let lastGeocodeRequest = 0;

  function cacheResult(cache, key, value) {
    if (cache.size >= 20) cache.delete(cache.keys().next().value);
    cache.set(key, value);
    return value;
  }

  async function fetchJson(url, options, serviceName) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18000);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (!response.ok) throw new Error(`${serviceName} returned HTTP ${response.status}.`);
      return await response.json();
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error(`${serviceName} took too long to respond. Please try again.`);
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function geocodeLocation(query) {
    const cacheKey = query.toLowerCase();
    if (geocodeCache.has(cacheKey)) return geocodeCache.get(cacheKey);

    const waitTime = Math.max(0, 1100 - (Date.now() - lastGeocodeRequest));
    if (waitTime) await new Promise((resolve) => setTimeout(resolve, waitTime));
    lastGeocodeRequest = Date.now();

    const params = new URLSearchParams({
      format: "jsonv2",
      addressdetails: "1",
      countrycodes: "in",
      limit: "1"
    });
    if (/^\d{6}$/.test(query)) params.set("postalcode", query);
    else params.set("q", query);

    const matches = await fetchJson(
      `https://nominatim.openstreetmap.org/search?${params}`,
      { headers: { Accept: "application/json" } },
      "OpenStreetMap geocoding"
    );
    const match = matches[0];
    if (!match) {
      throw new Error("No matching Indian postal code or area was found. Check the entry and try again.");
    }
    const origin = { latitude: Number(match.lat), longitude: Number(match.lon) };
    if (!Number.isFinite(origin.latitude) || !Number.isFinite(origin.longitude)) {
      throw new Error("OpenStreetMap returned an invalid location point.");
    }
    return cacheResult(geocodeCache, cacheKey, origin);
  }

  async function getNearbyElements(origin) {
    const cacheKey = `${origin.latitude.toFixed(5)},${origin.longitude.toFixed(5)}`;
    if (nearbyCache.has(cacheKey)) return nearbyCache.get(cacheKey);

    const { latitude, longitude } = origin;
    const query = `[out:json][timeout:15];(
      nwr(around:${SEARCH_RADIUS_METERS},${latitude},${longitude})["amenity"~"^(hospital|clinic|doctors|laboratory)$"];
      nwr(around:${SEARCH_RADIUS_METERS},${latitude},${longitude})["healthcare"~"^(hospital|clinic|doctor|doctors|laboratory|diagnostic_lab|medical_lab|lab)$"];
      nwr(around:${SEARCH_RADIUS_METERS},${latitude},${longitude})["healthcare:speciality"~"laboratory|diagnostic|pathology|blood test",i];
    );out center tags;`;
    const response = await fetchJson(
      "https://overpass-api.de/api/interpreter",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: new URLSearchParams({ data: query })
      },
      "OpenStreetMap places search"
    );
    if (!Array.isArray(response.elements)) {
      throw new Error("OpenStreetMap returned an unexpected places response.");
    }
    return cacheResult(nearbyCache, cacheKey, response.elements);
  }

  function facilityLink(facility) {
    const link = document.createElement("a");
    link.className = "nearby-map-link";
    link.href = `https://www.openstreetmap.org/?mlat=${facility.latitude}&mlon=${facility.longitude}#map=18/${facility.latitude}/${facility.longitude}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open map ↗";
    return link;
  }

  function facilityDirectionsLink(facility) {
    const link = document.createElement("a");
    link.className = "nearby-map-link";
    link.href = `https://www.google.com/maps/dir/?api=1&destination=${facility.latitude},${facility.longitude}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Directions ↗";
    return link;
  }

  function formatDistance(meters) {
    return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
  }

  function showNearbyMap(origin) {
    const latitudeMargin = SEARCH_RADIUS_METERS / 100000;
    const longitudeMargin = SEARCH_RADIUS_METERS / (85000 * Math.max(Math.cos(origin.latitude * Math.PI / 180), 0.1));
    const bounds = [
      origin.longitude - longitudeMargin,
      origin.latitude - latitudeMargin,
      origin.longitude + longitudeMargin,
      origin.latitude + latitudeMargin
    ].join(",");
    const params = new URLSearchParams({ bbox: bounds, layer: "mapnik", marker: `${origin.latitude},${origin.longitude}` });
    nearbyMap.src = `https://www.openstreetmap.org/export/embed.html?${params}`;
    nearbyMapContainer.hidden = false;
  }

  function showOpenStreetMapFallback(message, query, origin = null) {
    locationStatus.replaceChildren(document.createTextNode(`${message} `));
    const fallbackLink = document.createElement("a");
    fallbackLink.target = "_blank";
    fallbackLink.rel = "noopener noreferrer";
    fallbackLink.textContent = "Open this area on OpenStreetMap ↗";
    if (origin) {
      fallbackLink.href = `https://www.openstreetmap.org/?mlat=${origin.latitude}&mlon=${origin.longitude}#map=14/${origin.latitude}/${origin.longitude}`;
      nearbyResults.hidden = false;
      nearbyResultsTitle.textContent = `Care near ${query}`;
      nearbyMapContainer.hidden = false;
    } else {
      fallbackLink.href = `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}`;
    }
    locationStatus.append(fallbackLink);
  }

  function renderNearbyResults(facilities, label) {
    const categories = [
      ["hospitals", "Hospitals"],
      ["clinics", "Clinics"],
      ["labs", "Diagnostic labs"]
    ];
    const total = categories.reduce((count, [key]) => count + facilities[key].length, 0);
    nearbyResultsTitle.textContent = `Care near ${label}`;
    nearbyResultsList.replaceChildren();

    for (const [key, title] of categories) {
      const section = document.createElement("section");
      section.className = "nearby-category";
      section.dataset.category = key;
      const heading = document.createElement("h4");
      heading.textContent = `${title} (${facilities[key].length})`;
      section.append(heading);

      if (facilities[key].length === 0) {
        const empty = document.createElement("p");
        empty.className = "nearby-empty";
        empty.textContent = "No mapped places found in this category within 4 km.";
        section.append(empty);
      } else {
        const list = document.createElement("div");
        list.className = "nearby-facility-list";
        for (const facility of facilities[key]) {
          const card = document.createElement("article");
          card.className = "nearby-facility";
          const details = document.createElement("div");
          const name = document.createElement("h5");
          name.textContent = facility.name;
          const address = document.createElement("p");
          address.textContent = facility.address || "Address not listed";
          if (facility.phone) {
            const phone = document.createElement("p");
            phone.textContent = `Phone: ${facility.phone}`;
            details.append(phone);
          }
          if (facility.openingHours) {
            const hours = document.createElement("p");
            hours.textContent = `Hours: ${facility.openingHours}`;
            details.append(hours);
          }
          if (facility.is24Hours) {
            const hours = document.createElement("p");
            hours.textContent = "24-hour service";
            details.append(hours);
          } else if (facility.isOpenNow === true) {
            const hours = document.createElement("p");
            hours.textContent = "Open now";
            details.append(hours);
          } else if (facility.isOpenNow === false) {
            const hours = document.createElement("p");
            hours.textContent = "Currently closed";
            details.append(hours);
          }
          if (facility.isEmergency) {
            const emergency = document.createElement("p");
            emergency.textContent = "Emergency service listed";
            details.append(emergency);
          }
          if (facility.specialties.length) {
            const specialties = document.createElement("p");
            specialties.textContent = `Specialties: ${facility.specialties.join(", ")}`;
            details.append(specialties);
          }
          if (facility.verifiedAt) {
            const verified = document.createElement("p");
            verified.textContent = `Last verified: ${new Date(facility.verifiedAt).toLocaleDateString()}`;
            details.append(verified);
          } else {
            const verified = document.createElement("p");
            verified.textContent = "Last verified: Not available";
            details.append(verified);
          }
          if (facility.website) {
            const website = document.createElement("a");
            website.href = facility.website;
            website.target = "_blank";
            website.rel = "noopener noreferrer";
            website.textContent = "Website ↗";
            details.append(website);
          }
          const distance = document.createElement("span");
          distance.className = "nearby-distance";
          distance.textContent = formatDistance(facility.distanceMeters);
          details.append(name, address);
          const actions = document.createElement("div");
          actions.className = "nearby-facility-actions";
          actions.append(facilityLink(facility), facilityDirectionsLink(facility));
          card.append(details, distance, actions);
          list.append(card);
        }
        section.append(list);
      }
      nearbyResultsList.append(section);
    }

    nearbyResults.hidden = false;
    return total;
  }

  function setNearbyCategoryFilter(category) {
    for (const button of nearbyFilterButtons) {
      const selected = button.dataset.category === category;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
    for (const section of nearbyResultsList.querySelectorAll(".nearby-category")) {
      section.hidden = category !== "all" && section.dataset.category !== category;
    }
  }

  let activeServiceFilter = "";

  function applyNearbyServiceFilters() {
    const specialty = specialtyFilter?.value.trim().toLower();
    for (const card of nearbyResultsList.querySelectorAll(".nearby-facility")) {
      const category = card.closest(".nearby-category");
      if (!category) continue;
      const categoryName = category.dataset.category;
      let show = category.hidden === false;
      const activeCategory = [...nearbyFilterButtons].find((button) => button.classList.contains("is-active"))?.dataset.category ?? "all";
      show = activeCategory === "all" || activeCategory === categoryName;

      const facilityName = card.querySelector("h5")?.textContent ?? "";
      const cardText = card.textContent.toLowerCase();
      if (activeServiceFilter === "open" && !cardText.includes("open now")) show = false;
      if (activeServiceFilter === "24hours" && !cardText.includes("24-hour service")) show = false;
      if (activeServiceFilter === "emergency" && !cardText.includes("emergency service listed")) show = false;
      if (activeServiceFilter === "diagnostics" && categoryName !== "labs") show = false;
      if (specialty && !cardText.includes(specialty)) show = false;
      card.hidden = !show;
    }
  }

  for (const button of nearbyFilterButtons) {
    button.addEventListener("click", () => {
      setNearbyCategoryFilter(button.dataset.category);
      applyNearbyServiceFilters();
    });
  }

  for (const button of nearbyServiceButtons) {
    button.addEventListener("click", () => {
      const selected = activeServiceFilter !== button.dataset.service;
      activeServiceFilter = selected ? button.dataset.service : "";
      for (const serviceButton of nearbyServiceButtons) {
        const isActive = serviceButton.dataset.service === activeServiceFilter;
        serviceButton.classList.toggle("is-active", isActive);
        serviceButton.setAttribute("aria-pressed", String(isActive));
      }
      applyNearbyServiceFilters();
    });
  }

  specialtyFilter?.addEventListener("change", applyNearbyServiceFilters);

  async function searchNearby(origin, label) {
    nearbyResults.hidden = true;
    nearbyResultsList.replaceChildren();
    activeServiceFilter = "";
    for (const button of nearbyServiceButtons) {
      button.classList.remove("is-active");
      button.setAttribute("aria-pressed", "false");
    }
    if (specialtyFilter) specialtyFilter.value = "";
    setNearbyCategoryFilter("all");
    showNearbyMap(origin);
    locationStatus.textContent = `Searching for mapped care within 4 km of ${label}…`;
    searchNearbyButton.disabled = true;
    useLocationButton.disabled = true;
    try {
      const elements = await getNearbyElements(origin);
      const facilities = normalizeNearbyFacilities(elements, origin);
      const total = renderNearbyResults(facilities, label);
      locationStatus.textContent = total
        ? `Found ${total} mapped place${total === 1 ? "" : "s"} within 4 km. Check details with providers; map coverage may be incomplete.`
        : "No mapped care places were found within 4 km. Map coverage may be incomplete.";
    } catch (error) {
      showOpenStreetMapFallback(`Nearby search failed. ${error.message}`, label, origin);
    } finally {
      searchNearbyButton.disabled = false;
      useLocationButton.disabled = false;
    }
  }

  locationStatus.textContent = "Enter an Indian postal code or area, or use your current location.";

  locationSearchForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = locationInput.value.trim();
    if (!query) {
      locationStatus.textContent = "Enter an Indian postal code, city, or area to search.";
      return;
    }

    searchNearbyButton.disabled = true;
    useLocationButton.disabled = true;
    nearbyResults.hidden = true;
    nearbyResultsList.replaceChildren();
    locationStatus.textContent = "Finding the location point…";
    try {
      const origin = await geocodeLocation(query);
      await searchNearby(origin, query);
    } catch (error) {
      showOpenStreetMapFallback(`Location search failed. ${error.message}`, query);
      searchNearbyButton.disabled = false;
      useLocationButton.disabled = false;
    }
  });

  useLocationButton.addEventListener("click", () => {
    if (!("geolocation" in navigator)) {
      locationStatus.textContent = "Location isn’t available in this browser. Enter an Indian postal code or area instead.";
      return;
    }
    useLocationButton.disabled = true;
    searchNearbyButton.disabled = true;
    locationStatus.textContent = "Finding your location…";
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const origin = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        };
        locationInput.value = "";
        searchNearby(origin, "your current location");
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? "Location access was declined. Enter an Indian postal code or area to search."
          : "Couldn’t get your location. Enter an Indian postal code or area to search.";
        locationStatus.textContent = message;
        useLocationButton.disabled = false;
        searchNearbyButton.disabled = false;
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  });
}
