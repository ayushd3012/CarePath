# Firebase Hosting

This project retains Firebase Hosting for deploying the built static site. Firebase Authentication and Cloud Firestore integrations have been removed.

## Deploy

1. Create a Firebase project and install or run the Firebase CLI.
2. Sign in to the CLI:

   ```sh
   npx firebase-tools login
   ```

3. Build the site and deploy its `dist` directory:

   ```sh
   npm run build
   npx firebase-tools deploy --only hosting --project <your-project-id>
   ```

The local SQLite API is available only when running the Vite development server on this computer. Firebase Hosting serves static files and does not save symptom check-ins; use the unsaved demo mode on the hosted site.
