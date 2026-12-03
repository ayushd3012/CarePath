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
const results = document.querySelector("#results");
const formError = document.querySelector("#form-error");
const backToDetailsButton = document.querySelector("#back-to-details");
const firebasePanel = document.querySelector("#firebase-panel");
const firebaseMessage = document.querySelector("#firebase-message");
const accountForm = document.querySelector("#account-form");
const accountSession = document.querySelector("#account-session");
const accountSessionEmail = document.querySelector("#account-session-email");
const accountVerification = document.querySelector("#account-verification");
const refreshVerificationButton = document.querySelector("#refresh-verification");
const resendVerificationButton = document.querySelector("#resend-verification");
const signOutButton = document.querySelector("#sign-out");
const demoModeButton = document.querySelector("#demo-mode");
const firebaseError = document.querySelector("#firebase-error");
const storageNotice = document.querySelector("#storage-notice");
const consentCopy = document.querySelector("#consent-copy");
const privacyAcknowledgement = document.querySelector("#privacy-acknowledgement");
const intakeFields = document.querySelector("#intake-fields");
const continueButton = document.querySelector("#continue-to-symptoms");
const savedRecords = document.querySelector("#saved-records");
const savedRecordsTitle = document.querySelector("#saved-records h2");
const savedRecordsStatus = document.querySelector("#saved-records-status");
const savedRecordsList = document.querySelector("#saved-records-list");
const refreshRecordsButton = document.querySelector("#refresh-records");
const localRecordsLink = document.querySelector("#local-records-link");
const privacyNote = document.querySelector(".privacy-note");
let firebaseReady = false;
let localStorageReady = false;
let retentionReady = false;
let demoMode = false;
let activeUser = null;
let activeUserIsCareStaff = false;
let firebaseBackend = null;
const firebaseConfigPresent = [
  import.meta.env.VITE_FIREBASE_API_KEY,
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  import.meta.env.VITE_FIREBASE_PROJECT_ID,
  import.meta.env.VITE_FIREBASE_APP_ID
].every(Boolean);

function makeList(items) {
  const list = document.createElement("ul");
  for (const item of items) {
    const entry = document.createElement("li");
    entry.textContent = item;
    list.append(entry);
  }
  return list;
}

function showGuidance(guidance, savedRecordId = null, savedLocally = false) {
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
    : "This check-in was not saved. Firebase is not connected; this guidance is only for this page session.";
  if (savedRecordId && savedLocally) {
    saveStatus.textContent = `Saved on this computer as local record ${savedRecordId}. It will be deleted after 30 days. `;
    const recordsAnchor = document.createElement("a");
    recordsAnchor.href = "records.html";
    recordsAnchor.textContent = "Open the local records viewer.";
    saveStatus.append(recordsAnchor);
  } else {
    saveStatus.textContent = savedRecordId
      ? `Saved to your account as record ${savedRecordId}. It is scheduled for deletion after 30 days; Firestore deletion may take up to 24 hours after expiry. Only you and authorized care staff can access it.`
      : unsavedMessage;
  }
  const clearButton = document.createElement("button");
  clearButton.className = "clear-button";
  clearButton.type = "button";
  clearButton.dataset.action = "clear-check-in";
  clearButton.textContent = "Clear form entries";
  results.append(header, columns, disclaimer, saveStatus, clearButton);
  results.hidden = false;
  results.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function setFirebaseError(message) {
  if (!firebaseError) return;
  firebaseError.textContent = message;
  firebaseError.hidden = !message;
}

function firebaseErrorMessage(error, action) {
  if (!error.code && error.message) return `${action} failed. ${error.message}`;
  const messages = {
    "auth/email-already-in-use": "That email already has an account. Sign in instead.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Choose a stronger password with at least 8 characters.",
    "auth/too-many-requests": "Too many attempts. Wait a while and try again.",
    "auth/network-request-failed": "Could not reach Firebase. Check your connection and try again.",
    "auth/operation-not-allowed": "Email/password sign-in is not enabled in Firebase Authentication.",
    "permission-denied": "Firebase denied this request. Check the deployed Firestore rules and account permissions.",
    "unavailable": "Firebase is temporarily unavailable. Try again."
  };
  const detail = messages[error.code] ?? `Firebase returned ${error.code ?? "an unknown error"}.`;
  return `${action} failed. ${detail}`;
}

function setPersonalFieldsRequired(required) {
  personalForm.elements.preferredName.required = required;
  personalForm.elements.age.required = required;
}

function setStorageConsentCopy(storageMode) {
  if (!storageNotice || !consentCopy) return;
  const heading = document.createElement("strong");
  if (storageMode === "firebase") {
    setPersonalFieldsRequired(true);
    heading.textContent = "Your check-in will be saved to Firebase.";
    storageNotice.replaceChildren(
      heading,
      document.createTextNode(" Your name, exact age, symptoms, and the optional phone number you provide will be included. No address is collected. Only you and authorized care staff can access it. It is scheduled for deletion after 30 days; Firestore deletion may take up to 24 hours after expiry.")
    );
    storageNotice.classList.add("secure-storage-notice");
    consentCopy.textContent = "I consent to save my name, exact age, symptoms, and any optional phone number I provide to this Firebase project for 30 days. I understand that only my verified account and authorized care staff can access the record, and I can delete it sooner.";
    const submitButton = symptomForm.querySelector('button[type="submit"]');
    submitButton.textContent = "Save & get guidance →";
    if (privacyNote) privacyNote.textContent = "Saved to Firebase after consent";
  } else if (storageMode === "local") {
    setPersonalFieldsRequired(true);
    heading.textContent = "Your check-in will be saved on this computer.";
    storageNotice.replaceChildren(
      heading,
      document.createTextNode(" Your name, exact age, symptoms, and optional phone number will be stored in a local SQLite database on this computer for 30 days. Anyone with the local records password can view them. This storage is not shared or suitable for a public website.")
    );
    storageNotice.classList.add("secure-storage-notice");
    consentCopy.textContent = "I consent to save my name, exact age, symptoms, and any optional phone number I provide on this computer for 30 days. I understand that the local administrator can view the record and delete it sooner.";
    const submitButton = symptomForm.querySelector('button[type="submit"]');
    submitButton.textContent = "Save locally & get guidance →";
    if (privacyNote) privacyNote.textContent = "Stored on this computer after consent";
  } else {
    setPersonalFieldsRequired(false);
    heading.textContent = "Prototype: nothing is saved.";
    storageNotice.replaceChildren(
      heading,
      document.createTextNode(" Your check-in stays in this page session and is not sent or saved. Name and exact age are optional in demo mode. Don’t enter real patient information.")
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
  firebaseMessage.textContent = "Unsaved demo mode. This check-in stays in this page session and will not be sent to a database.";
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

function makeSavedRecordCard(record, isCareStaff) {
  const card = document.createElement("article");
  card.className = "saved-record-card";
  const title = document.createElement("h3");
  const savedDate = record.createdAt?.toDate?.();
  title.textContent = `${record.preferredName || "Check-in"}${savedDate ? ` · ${savedDate.toLocaleString()}` : ""}`;
  const meta = document.createElement("p");
  const details = [
    record.age !== undefined ? `Age: ${record.age}` : "",
    record.phone ? `Phone: ${record.phone}` : "",
    isCareStaff ? `Owner reference: ${record.ownerUid}` : ""
  ].filter(Boolean);
  meta.textContent = details.join(" · ");
  const symptoms = document.createElement("p");
  symptoms.textContent = record.symptoms;
  const summary = document.createElement("p");
  summary.className = "saved-record-summary";
  summary.textContent = `Duration: ${record.duration} · Severity: ${record.severity}`;
  const deleteButton = document.createElement("button");
  deleteButton.className = "clear-button";
  deleteButton.type = "button";
  deleteButton.textContent = "Delete record";
  deleteButton.addEventListener("click", async () => {
    if (!window.confirm("Permanently delete this saved check-in?")) return;
    deleteButton.disabled = true;
    try {
      await firebaseBackend.removeIntake(record.id);
      await loadSavedRecords(activeUser, activeUserIsCareStaff);
    } catch (error) {
      savedRecordsStatus.textContent = firebaseErrorMessage(error, "Deleting the record");
      deleteButton.disabled = false;
    }
  });
  card.append(title, meta, symptoms, summary, deleteButton);
  return card;
}

async function loadSavedRecords(user, isCareStaff) {
  if (!savedRecords || !user) return;
  savedRecords.hidden = false;
  savedRecordsTitle.textContent = isCareStaff ? "Recent patient check-ins" : "Saved check-ins";
  savedRecordsStatus.textContent = "Loading saved check-ins…";
  savedRecordsList.replaceChildren();
  try {
    const records = await firebaseBackend.getSavedIntakes(user, isCareStaff);
    if (records.length === 0) {
      savedRecordsStatus.textContent = isCareStaff ? "No patient check-ins found." : "You don’t have any saved check-ins yet.";
      return;
    }
    savedRecordsStatus.textContent = isCareStaff
      ? `Showing up to ${records.length} recent check-ins. Staff access is enabled for this verified account.`
      : `Showing ${records.length} of your most recent check-ins.`;
    for (const record of records) {
      savedRecordsList.append(makeSavedRecordCard(record, isCareStaff));
    }
  } catch (error) {
    savedRecordsStatus.textContent = firebaseErrorMessage(error, "Loading saved check-ins");
  }
}

async function updateAuthenticatedState(user) {
  activeUser = user;
  setFirebaseError("");
  accountForm.hidden = Boolean(user);
  accountSession.hidden = !user;

  if (!user) {
    demoMode = false;
    activeUserIsCareStaff = false;
    demoModeButton.hidden = false;
    personalForm.hidden = true;
    symptomForm.hidden = true;
    savedRecords.hidden = true;
    firebaseMessage.textContent = "Sign in or create a verified email account before entering information to be saved, or choose unsaved demo mode.";
    return;
  }

  demoMode = false;
  accountSessionEmail.textContent = user.email ?? "";
  const verified = user.emailVerified;
  accountVerification.hidden = verified;
  refreshVerificationButton.hidden = verified;
  resendVerificationButton.hidden = verified;
  personalForm.hidden = !verified;
  symptomForm.hidden = true;
  privacyAcknowledgement.checked = false;
  intakeFields.disabled = true;
  continueButton.disabled = true;

  if (!verified) {
    activeUserIsCareStaff = false;
    demoModeButton.hidden = false;
    savedRecords.hidden = true;
    firebaseMessage.textContent = "Check your inbox for Firebase’s verification email. Verify your address before continuing, or use unsaved demo mode.";
    return;
  }

  try {
    activeUserIsCareStaff = await firebaseBackend.hasCareStaffClaim(user);
  } catch (error) {
    activeUserIsCareStaff = false;
    setFirebaseError(firebaseErrorMessage(error, "Checking staff access"));
  }
  try {
    retentionReady = await firebaseBackend.isRetentionEnabled();
  } catch (error) {
    retentionReady = false;
    setFirebaseError(firebaseErrorMessage(error, "Checking the 30-day deletion policy"));
  }
  if (!retentionReady) {
    demoModeButton.hidden = false;
    personalForm.hidden = true;
    firebaseMessage.textContent = "Firebase is connected, but the 30-day deletion policy is not confirmed. Enable Firestore TTL and the setup marker before saving real check-ins, or use unsaved demo mode.";
    await loadSavedRecords(user, activeUserIsCareStaff);
    return;
  }

  demoModeButton.hidden = true;
  personalForm.hidden = false;
  firebaseMessage.textContent = "Your email is verified. Complete the separate storage consent before saving a check-in.";
  setStorageConsentCopy("firebase");
  await loadSavedRecords(user, activeUserIsCareStaff);
}

async function initializeFirebaseForm() {
  if (!firebasePanel || !personalForm || !symptomForm) return;

  if (!firebaseConfigPresent) {
    firebaseReady = false;
    try {
      const response = await fetch("/api/local/status", { cache: "no-store" });
      const status = await response.json();
      if (!response.ok || status.storage !== "local-sqlite" || status.localOnly !== true) {
        throw new Error(status.error ?? "The local SQLite service is unavailable.");
      }
      localStorageReady = true;
      firebaseMessage.textContent = "Local SQLite is active. Check-ins are stored only on this computer and deleted after 30 days.";
      demoModeButton.textContent = "Continue without saving";
      demoModeButton.hidden = false;
      personalForm.hidden = false;
      localRecordsLink.hidden = false;
      setStorageConsentCopy("local");
      return;
    } catch (error) {
      localStorageReady = false;
      firebaseMessage.textContent = "Local SQLite is unavailable. This check-in can only run in unsaved demo mode.";
      setFirebaseError(`Checking local storage failed: ${error.message}`);
    }
    demoModeButton.hidden = false;
    setStorageConsentCopy("demo");
    return;
  }

  try {
    firebaseBackend = await import("./firebase-intake.js");
  } catch (error) {
    firebaseMessage.textContent = "Firebase could not be loaded. Check the network and app build; check-ins are disabled.";
    setFirebaseError(`Loading the Firebase SDK failed: ${error.message}`);
    demoModeButton.hidden = false;
    setStorageConsentCopy("demo");
    return;
  }
  if (!firebaseBackend.isFirebaseConfigured) {
    firebaseMessage.textContent = "Firebase configuration is incomplete. Check the VITE_FIREBASE values in .env.local.";
    demoModeButton.hidden = false;
    setStorageConsentCopy("demo");
    return;
  }

  firebaseReady = true;
  setStorageConsentCopy("firebase");
  accountForm.hidden = false;
  firebaseMessage.textContent = "Sign in or create a verified email account before entering information to be saved.";

  accountForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const action = event.submitter?.dataset.authAction;
    if (action !== "sign-in" && action !== "sign-up") return;
    const submitButtons = accountForm.querySelectorAll('button[type="submit"]');
    submitButtons.forEach((button) => { button.disabled = true; });
    setFirebaseError("");
    try {
      const email = accountForm.elements.email.value.trim();
      const password = accountForm.elements.password.value;
      if (action === "sign-up") {
        await firebaseBackend.createAccount(email, password);
        firebaseMessage.textContent = "Account created. Verify your email before entering or saving health information.";
      } else {
        await firebaseBackend.signIn(email, password);
      }
      accountForm.elements.password.value = "";
    } catch (error) {
      setFirebaseError(firebaseErrorMessage(error, action === "sign-up" ? "Creating the account" : "Signing in"));
    } finally {
      submitButtons.forEach((button) => { button.disabled = false; });
    }
  });

  signOutButton.addEventListener("click", async () => {
    try {
      resetFormEntries();
      await firebaseBackend.signOutAccount();
    } catch (error) {
      setFirebaseError(firebaseErrorMessage(error, "Signing out"));
    }
  });

  refreshVerificationButton.addEventListener("click", async () => {
    try {
      await firebaseBackend.refreshUser(activeUser);
      await updateAuthenticatedState(activeUser);
      if (!activeUser.emailVerified) {
        setFirebaseError("Firebase has not confirmed the email yet. Open the verification link, then try again.");
      }
    } catch (error) {
      setFirebaseError(firebaseErrorMessage(error, "Refreshing email verification"));
    }
  });

  resendVerificationButton.addEventListener("click", async () => {
    try {
      await firebaseBackend.resendVerification(activeUser);
      firebaseMessage.textContent = "A new verification email has been sent.";
      setFirebaseError("");
    } catch (error) {
      setFirebaseError(firebaseErrorMessage(error, "Sending the verification email"));
    }
  });

  firebaseBackend.watchAuth((user) => {
    updateAuthenticatedState(user).catch((error) => {
      setFirebaseError(firebaseErrorMessage(error, "Checking the signed-in account"));
    });
  }).catch((error) => {
    setFirebaseError(firebaseErrorMessage(error, "Preparing the secure account session"));
  });
}

demoModeButton?.addEventListener("click", startDemoMode);

if (personalForm && symptomForm) {
  personalForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (localStorageReady && !demoMode && !privacyAcknowledgement.checked) {
      setFirebaseError("Agree to the local 30-day storage notice before continuing.");
      return;
    }
    if (firebaseReady && !demoMode && (!activeUser?.emailVerified || !privacyAcknowledgement.checked)) {
      setFirebaseError("Sign in with a verified email and agree to the 30-day storage notice before continuing.");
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
    const guidance = getGuidance(symptoms, durationInput.value, severityInput.value);
    if (localStorageReady && !demoMode) {
      if (!privacyAcknowledgement.checked) {
        setFirebaseError("Your local storage consent is required before saving this check-in.");
        return;
      }
      const submitButton = symptomForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      setFirebaseError("");
      try {
        const response = await fetch("/api/local/intakes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            consent: true,
            preferredName: personalForm.elements.preferredName.value,
            age: Number(personalForm.elements.age.value),
            phone: personalForm.elements.phone.value,
            symptoms,
            duration: durationInput.value,
            severity: severityInput.value
          })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "The local database rejected the check-in.");
        showGuidance(guidance, result.id, true);
      } catch (error) {
        setFirebaseError(`Saving locally failed. ${error.message}`);
      } finally {
        submitButton.disabled = false;
      }
      return;
    }
    if (firebaseReady && !demoMode) {
      if (!activeUser?.emailVerified || !privacyAcknowledgement.checked) {
        setFirebaseError("Your verified sign-in or storage consent has expired. Sign in again before saving this check-in.");
        return;
      }
      const submitButton = symptomForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      setFirebaseError("");
      try {
        const details = {
          preferredName: personalForm.elements.preferredName.value,
          age: personalForm.elements.age.value,
          phone: personalForm.elements.phone.value
        };
        const recordId = await firebaseBackend.saveIntake(activeUser, details, symptoms, durationInput.value, severityInput.value);
        showGuidance(guidance, recordId);
        await loadSavedRecords(activeUser, activeUserIsCareStaff);
      } catch (error) {
        setFirebaseError(firebaseErrorMessage(error, "Saving the check-in"));
      } finally {
        submitButton.disabled = false;
      }
    } else {
      showGuidance(guidance);
    }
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

refreshRecordsButton?.addEventListener("click", () => {
  loadSavedRecords(activeUser, activeUserIsCareStaff);
});

initializeFirebaseForm();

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
          card.append(details, distance, facilityLink(facility));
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

  for (const button of nearbyFilterButtons) {
    button.addEventListener("click", () => setNearbyCategoryFilter(button.dataset.category));
  }

  async function searchNearby(origin, label) {
    nearbyResults.hidden = true;
    nearbyResultsList.replaceChildren();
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
