# Local SQLite storage

CarePath uses a local SQLite database when the app is started with Vite and Firebase Web app configuration is absent. This is for a single-computer prototype only; it is not a shared database, cloud service, or production patient-record system.

## Run and open records

Use Node.js 22.12 or later:

```sh
npm install
npm run dev
```

On the first start, CarePath creates a random local records password in the ignored `.env.local` file as `CAREPATH_ADMIN_PASSWORD`. Keep that file private and do not commit or share it. The SQLite database is stored in the ignored `.data/carepath.sqlite` directory with local filesystem permissions.

Open the **Symptom guide**, review the local-storage notice, enter the required name and exact age, and explicitly consent before saving. To review or delete records, open `http://127.0.0.1:5173/records.html` and enter the value of `CAREPATH_ADMIN_PASSWORD` from `.env.local`. The login is held in an HTTP-only, same-site session cookie for up to one hour. Five failed password attempts temporarily lock the login.

Only the local server's loopback address is enabled by default. Local records are not sent to Firebase, synced to another device, or included in a static production build. Keep the computer account and database directory protected; the SQLite file is not encrypted. Anyone with access to the computer and local records password can view the check-ins.

## Retention and deletion

Local check-ins expire after 30 days and are removed when the local server starts or when the database is accessed after expiry. This prototype does not run cleanup while the server is stopped. The local records page lets the administrator delete an individual record sooner. To delete the entire local database, stop Vite and remove `.data/carepath.sqlite`.

Back up the SQLite file only to a protected location, and stop Vite before copying it. Do not use this local mode for real patient data, a public website, multiple users, or clinical care. Use a properly configured and reviewed hosted backend for those cases.
