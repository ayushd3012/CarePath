# Local SQLite storage

CarePath uses a local SQLite database when the app is started with Vite. Consented check-ins submitted through the Symptom Guide are saved only to this computer. This is for a single-computer prototype only; it is not a shared database, cloud service, or production patient-record system.

## Run and open records

Use Node.js 22.12 or later:

```sh
npm install
npm run dev
```

On the first start, CarePath creates a random local records password in the ignored `.env.local` file as `CAREPATH_ADMIN_PASSWORD`. The default admin username is `admin`; set `CAREPATH_ADMIN_USERNAME` in `.env.local` to choose another. Keep the file private and do not commit or share it. The SQLite database is created in the ignored `.data/carepath.sqlite` directory with local filesystem permissions.

Open the **Symptom guide**, review the local-storage notice, enter the required name and exact age, and explicitly consent before saving. Gender identity and phone number are optional. To review or delete records, open `http://127.0.0.1:5173/records.html` and enter the admin username and password configured in `.env.local` (username defaults to `admin`). The server validates both credentials and grants an HTTP-only, same-site session cookie for up to one hour. Five failed login attempts temporarily lock the login.

Only the local server's loopback address is enabled by default. Local records are not synced to another device or included in a static production build. Keep the computer account and database directory protected; the SQLite file is not encrypted. Anyone with access to the computer and admin credentials can view the check-ins.

## Retention and deletion

Local check-ins expire after 30 days and are removed when the local server starts or when the database is accessed after expiry. This prototype does not run cleanup while the server is stopped. The local records page lets the administrator delete an individual record sooner. To delete the entire local database, stop Vite and remove `.data/carepath.sqlite`.

Back up the SQLite file only to a protected location, and stop Vite before copying it. Do not use this local mode for real patient data, a public website, multiple users, or clinical care. Use a properly configured and reviewed hosted backend for those cases.
