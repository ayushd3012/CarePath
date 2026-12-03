# Firebase setup

CarePath can use Firebase Authentication and Cloud Firestore when configured. This repository contains the client integration and restrictive Firestore rules, but it does not contain a Firebase project configuration or credentials. When Firebase is not configured, local Vite development uses SQLite on this computer instead; see [LOCAL_STORAGE.md](./LOCAL_STORAGE.md). Local SQLite data is not synced or available to deployed/static sites.

## Data handled

Firebase records contain a generated Firestore record ID, the owner's Firebase Auth UID, name, exact age (whole number, 0–120), an optional phone number, symptoms, duration, severity, and creation/expiry timestamps. Name and age are required for saved records; all personal details are optional in unsaved demo mode. The form does not collect a street address, and Firestore rules reject address fields.

The app does not collect identity-document images or numbers. The account email is managed by Firebase Authentication and is not copied into the intake document. Passwords are never stored by CarePath. Age and symptoms remain sensitive personal and health-related data, so do not collect real patient records until the project, access controls, retention policy, and required privacy/legal review are complete. Existing records from an earlier version that contain addresses remain in Firestore until deleted manually or removed by the configured TTL policy; delete them sooner if required.

## Create and configure a Firebase project

1. Create a Firebase project and register a Web app in the [Firebase console](https://console.firebase.google.com/).
2. Enable **Authentication → Sign-in method → Email/Password**. Configure email verification and add the eventual Hosting domain to Authorized domains.
3. Create a Cloud Firestore database in Native mode. Choose its region carefully; it cannot be changed later.
4. Copy the Web app config values into a new `.env.local` file based on `.env.example`. The web config is public client configuration, not a service-account credential. Do not put service-account keys or Admin SDK credentials in this project.
5. Install and start the local app:

   ```sh
   npm install
   npm run dev
   ```

   Vite reads `.env.local`; the checked-in `.env.example` contains blank values. Firebase Auth uses session-only browser persistence, so users must sign in again in a later browser session.

6. Install Java 21 or later and make it available in your shell. For the user-local Temurin runtime installed during this setup, export:

   ```sh
   export JAVA_HOME="$HOME/.local/share/carepath/temurin-21/Contents/Home"
   export PATH="$JAVA_HOME/bin:$PATH"
   ```

   Then test the Firestore rules in the local emulator:

   ```sh
   npx firebase-tools emulators:exec --only firestore --project demo-carepath "npm run test:rules"
   ```

7. Link the Firebase CLI to the project, build, and deploy rules/indexes and Hosting:

   ```sh
   npx firebase-tools login
   npx firebase-tools use --add
   npm run build
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   npx firebase-tools deploy --only hosting
   ```

## Enable 30-day deletion before collecting real records

In the Google Cloud console, open **Firestore → Time-to-live → Create policy**. Set the collection group to `intakes` and the timestamp field to `expiresAt`. Wait until the policy is active, then create this Firestore document using the Firebase console:

```text
Collection: appConfig
Document ID: retention
Field: ttlReady (boolean) = true
```

The app and Firestore rules both block new records until this marker exists. Only a project administrator can change it. If TTL is disabled, remove the marker to stop new saves. Firestore TTL deletions are asynchronous and can take up to 24 hours after expiry; TTL deletions may incur Firestore charges. See the [Firestore TTL documentation](https://firebase.google.com/docs/firestore/ttl).

The app asks for explicit consent before saving. Users can delete their own records sooner. The staff view is limited to verified accounts granted the `careStaff: true` custom claim. Assign that claim only from a trusted Admin SDK environment after verifying staff identity; never grant it from browser code. Until that is done, staff access is denied.

## Before production

- Test the rules in the Firebase Emulator and confirm owner/staff access and deletion behavior.
- Enable Firebase App Check and review Firebase Authentication protections.
- Confirm applicable privacy, consent, health-data, data-residency, and incident-response requirements with your organization. Firebase setup alone does not establish regulatory compliance.
- Do not collect real patient records until the project, rules, email verification, staff roles, TTL policy, and required privacy/legal review are complete.
