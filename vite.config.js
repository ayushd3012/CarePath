import { randomBytes } from "node:crypto";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalApiHandler } from "./local-api.js";
import { createLocalStore } from "./local-store.js";
import { defineConfig, loadEnv } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

function getLocalAdminCredentials(mode) {
  const env = loadEnv(mode, root, "");
  const username = env.CAREPATH_ADMIN_USERNAME || "admin";
  if (env.CAREPATH_ADMIN_PASSWORD) {
    return { username, password: env.CAREPATH_ADMIN_PASSWORD };
  }

  const password = randomBytes(32).toString("base64url");
  const envPath = resolve(root, ".env.local");
  const existing = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  appendFileSync(envPath, `${existing && !existing.endsWith("\n") ? "\n" : ""}CAREPATH_ADMIN_PASSWORD=${password}\n`, { mode: 0o600 });
  chmodSync(envPath, 0o600);
  console.info("Generated a local records access password in .env.local.");
  return { username, password };
}

function localStoragePlugin({ username, password }) {
  let store;

  function attachApi(server) {
    const dataDirectory = resolve(root, ".data");
    mkdirSync(dataDirectory, { recursive: true, mode: 0o700 });
    chmodSync(dataDirectory, 0o700);
    const databasePath = resolve(dataDirectory, "carepath.sqlite");
    store = createLocalStore(databasePath);
    chmodSync(databasePath, 0o600);
    store.cleanup();
    server.middlewares.use(createLocalApiHandler({
      store,
      adminUsername: username,
      adminPassword: password
    }));
    server.httpServer?.once("close", () => store.close());
  }

  return {
    name: "carepath-local-sqlite",
    configureServer: attachApi,
    configurePreviewServer: attachApi
  };
}

export default defineConfig(({ command, mode }) => ({
  plugins: command === "serve" ? [localStoragePlugin(getLocalAdminCredentials(mode))] : [],
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
  build: {
    rollupOptions: {
      input: {
        home: resolve(root, "index.html"),
        howItWorks: resolve(root, "how-it-works.html"),
        symptomGuide: resolve(root, "symptom-guide.html"),
        findCare: resolve(root, "find-care.html"),
        emergency: resolve(root, "emergency.html"),
        records: resolve(root, "records.html")
      }
    }
  }
}));
