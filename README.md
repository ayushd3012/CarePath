# CarePath

CarePath is a multi-page healthcare guidance website. It helps people reflect on symptoms, consider appropriate next steps, and look for nearby care. It provides general information only; it does not diagnose, replace a healthcare professional, or provide emergency services.

## Features

- Separate pages for Home, How it works, Symptom guide, Find care, and Emergency help.
- A two-step symptom check-in that asks for personal details before symptoms.
- Cautious general guidance, with prompts to seek urgent or professional care when appropriate.
- Nearby hospitals, clinics, and diagnostic labs in India using OpenStreetMap data. Search by Indian PIN code or area, or choose the browser's current location. Results are filtered to a 4 km straight-line radius.
- Local SQLite storage and a password-protected records viewer for single-computer prototyping.
- Optional Firebase Authentication and Cloud Firestore integration for consent-based, 30-day check-in storage when fully configured.
- Unsaved demo mode remains available when the user does not want to save a check-in.

## Requirements

- Node.js 22.12 or later and npm
- A modern browser

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (by default, `http://127.0.0.1:5173`). If the development server is already running, reuse that URL rather than starting a second Vite process.

Create a production build with:

```sh
npm run build
npm run preview
```

## Firebase setup

If Firebase is not configured, `npm run dev` uses local SQLite on this computer. The local database is not available to deployed/static sites or other devices. See [LOCAL_STORAGE.md](./LOCAL_STORAGE.md) for the local password, records viewer, and data-retention details.

For Firebase Authentication, Cloud Firestore, access rules, retention setup, and deployment instructions, see [FIREBASE_SETUP.md](./FIREBASE_SETUP.md). Firebase requires a project and Web app config. Do not commit `.env.local`, service-account credentials, or other secrets.

## Nearby-care search and privacy

The Find care page uses OpenStreetMap's Nominatim geocoder and Overpass places data. A PIN code resolves to an approximate map point, so the 4 km search radius may not be centered on a person's exact address. Map data may be incomplete or out of date.

The postal code or coordinates are sent to OpenStreetMap when a search is submitted. CarePath does not save search locations or include symptoms and personal details in those places queries. The public endpoints are best-effort and may throttle or time out. See [CARE_SEARCH.md](./CARE_SEARCH.md) for limitations, attribution, and service policies.

## Tests

Run the nearby-care classification and distance tests:

```sh
npm run test:unit
npm run test:nearby-care
npm run test:triage
```

Run Firestore rules tests with the Firebase emulator running:

```sh
npx firebase-tools emulators:exec --only firestore --project demo-carepath "npm run test:rules"
```

The Firestore rules emulator requires a Java runtime. `npm run test:unit` includes local SQLite, symptom guidance, and nearby-care tests and does not require the emulator.

## Safety and privacy notice

CarePath is a prototype, not a medical device or clinical decision-support system. Do not rely on it for diagnosis or treatment. Seek emergency help for an emergency and contact a qualified healthcare professional for medical concerns.

Saving a symptom check-in requires a name and exact age, with an optional phone number; the form does not collect a street address. Local records are visible to anyone with access to the computer and local password, are not encrypted, and are not suitable for real patient data. In unsaved demo mode, personal details are optional and are not sent or stored. Firebase cloud storage requires a configured project, security rules, retention policy, access controls, and required privacy/legal review before real records are collected.

The symptom guide uses unvalidated keyword rules and is not clinically validated. A qualified clinician must review the guidance, escalation rules, and intended use before any real-world clinical use. See [MEDICAL_SAFETY.md](./MEDICAL_SAFETY.md).
