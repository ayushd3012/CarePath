# CarePath

CarePath is a multi-page healthcare guidance website. It helps people reflect on symptoms, consider appropriate next steps, and look for nearby care. It provides general information only; it does not diagnose, replace a healthcare professional, or provide emergency services.

## Features

- Separate pages for Home, How it works, Symptom guide, Find care, and Emergency help.
- A two-step symptom check-in that asks for personal details before symptoms.
- Cautious general guidance, with prompts to seek urgent or professional care when appropriate.
- Nearby hospitals, clinics, and diagnostic labs in India using OpenStreetMap data. Search by Indian PIN code or area, or choose the browser's current location. Results are filtered to a 4 km straight-line radius.
- Local SQLite storage and a password-protected records viewer for single-computer prototyping.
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

## Firebase Hosting

Firebase is used only to host the built static site; authentication and cloud database integration have been removed. See [FIREBASE_HOSTING.md](./FIREBASE_HOSTING.md) for deployment steps. The local SQLite database is available only when running Vite on this computer and is not included in the hosted site.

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

`npm run test:unit` includes local SQLite, symptom guidance, and nearby-care tests.

## Safety and privacy notice

CarePath is a prototype, not a medical device or clinical decision-support system. Do not rely on it for diagnosis or treatment. Seek emergency help for an emergency and contact a qualified healthcare professional for medical concerns.

Saving a symptom check-in requires a name and exact age; gender identity and phone number are optional. The form does not collect a street address. Local records are visible to anyone with access to the computer and local password, are not encrypted, and are not suitable for real patient data. In unsaved demo mode, personal details are optional and are not sent or stored. The static Firebase-hosted site has no database and cannot save check-ins.

The symptom guide uses unvalidated keyword rules and is not clinically validated. A qualified clinician must review the guidance, escalation rules, and intended use before any real-world clinical use. See [MEDICAL_SAFETY.md](./MEDICAL_SAFETY.md).
