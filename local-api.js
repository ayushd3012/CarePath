import { randomBytes, timingSafeEqual } from "node:crypto";
import { LocalIntakeValidationError } from "./local-store.js";

const sessionCookie = "carepath_local_session";
const sessionLifetimeMs = 60 * 60 * 1000;
const maxRequestBytes = 16 * 1024;

function sendJson(response, statusCode, data, headers = {}) {
  const body = JSON.stringify(data);
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    ...headers
  });
  response.end(body);
}

async function readJson(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > maxRequestBytes) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Send a valid JSON request body.");
    error.statusCode = 400;
    throw error;
  }
}

function hasSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function suppliedSession(request) {
  const cookies = request.headers.cookie?.split(";") ?? [];
  const match = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(`${sessionCookie}=`));
  if (!match) return "";
  try {
    return decodeURIComponent(match.slice(sessionCookie.length + 1));
  } catch {
    return "";
  }
}

function credentialsMatch(suppliedUsername, suppliedPassword, adminUsername, adminPassword) {
  if (
    typeof suppliedUsername !== "string" ||
    typeof suppliedPassword !== "string" ||
    !adminUsername ||
    !adminPassword
  ) return false;
  const suppliedUsernameBytes = Buffer.from(suppliedUsername);
  const adminUsernameBytes = Buffer.from(adminUsername);
  const suppliedPasswordBytes = Buffer.from(suppliedPassword);
  const adminPasswordBytes = Buffer.from(adminPassword);
  const usernameMatches = suppliedUsernameBytes.length === adminUsernameBytes.length &&
    timingSafeEqual(suppliedUsernameBytes, adminUsernameBytes);
  const passwordMatches = suppliedPasswordBytes.length === adminPasswordBytes.length &&
    timingSafeEqual(suppliedPasswordBytes, adminPasswordBytes);
  return usernameMatches && passwordMatches;
}

export function createLocalApiHandler({ store, adminUsername, adminPassword }) {
  const sessions = new Map();
  let failedLogins = 0;
  let loginBlockedUntil = 0;

  return (request, response, next) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (!url.pathname.startsWith("/api/local/")) {
      next();
      return;
    }

    void (async () => {
      if (!hasSameOrigin(request)) {
        sendJson(response, 403, { error: "Cross-origin requests are not allowed." });
        return;
      }

      store.cleanup();
      if (request.method === "GET" && url.pathname === "/api/local/status") {
        sendJson(response, 200, { enabled: true, storage: "local-sqlite", localOnly: true, retentionDays: 30 });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/local/session") {
        if (Date.now() < loginBlockedUntil) {
          sendJson(response, 429, { error: "Too many sign-in attempts. Wait one minute and try again." });
          return;
        }
        const body = await readJson(request);
        if (!credentialsMatch(body?.username, body?.password, adminUsername, adminPassword)) {
          failedLogins += 1;
          if (failedLogins >= 5) {
            failedLogins = 0;
            loginBlockedUntil = Date.now() + 60 * 1000;
          }
          sendJson(response, 401, { error: "The username or password is incorrect." });
          return;
        }
        failedLogins = 0;
        loginBlockedUntil = 0;
        const token = randomBytes(32).toString("base64url");
        sessions.set(token, Date.now() + sessionLifetimeMs);
        sendJson(response, 200, { authenticated: true }, {
          "Set-Cookie": `${sessionCookie}=${token}; HttpOnly; SameSite=Strict; Path=/api/local; Max-Age=3600`
        });
        return;
      }

      if (request.method === "DELETE" && url.pathname === "/api/local/session") {
        const token = suppliedSession(request);
        if (token) sessions.delete(token);
        sendJson(response, 200, { authenticated: false }, {
          "Set-Cookie": `${sessionCookie}=; HttpOnly; SameSite=Strict; Path=/api/local; Max-Age=0`
        });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/local/intakes") {
        const body = await readJson(request);
        const saved = store.save(body);
        sendJson(response, 201, saved);
        return;
      }

      const token = suppliedSession(request);
      const expiresAt = sessions.get(token);
      if (!token || !expiresAt || expiresAt <= Date.now()) {
        if (token) sessions.delete(token);
        sendJson(response, 401, { error: "Unlock local records to continue." });
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/local/intakes") {
        sendJson(response, 200, { records: store.list() });
        return;
      }

      if (request.method === "DELETE" && url.pathname === "/api/local/intakes") {
        const deleted = store.clear();
        sendJson(response, 200, { deleted: true, count: deleted });
        return;
      }

      const deleteMatch = url.pathname.match(/^\/api\/local\/intakes\/([^/]+)$/);
      if (request.method === "DELETE" && deleteMatch) {
        const id = decodeURIComponent(deleteMatch[1]);
        const removed = store.remove(id);
        if (!removed) {
          sendJson(response, 404, { error: "The check-in was not found or has expired." });
          return;
        }
        sendJson(response, 200, { deleted: true });
        return;
      }

      sendJson(response, 404, { error: "Local storage endpoint not found." });
    })().catch((error) => {
      if (error instanceof LocalIntakeValidationError) {
        sendJson(response, 400, { error: error.message });
        return;
      }
      if (error.statusCode) {
        sendJson(response, error.statusCode, { error: error.message });
        return;
      }
      console.error("CarePath local storage request failed:", error);
      sendJson(response, 500, { error: "Local storage could not complete the request." });
    });
  };
}
