import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createLocalApiHandler } from "../local-api.js";
import { createLocalStore } from "../local-store.js";

const adminUsername = "local-test-admin";
const adminPassword = "local-test-password";

function validIntake(overrides = {}) {
  return {
    consent: true,
    preferredName: "Test User",
    age: 35,
    symptoms: "A test symptom",
    duration: "today",
    severity: "mild",
    ...overrides
  };
}

async function startApi(t) {
  const store = createLocalStore(":memory:");
  const api = createLocalApiHandler({ store, adminUsername, adminPassword });
  const server = createServer((request, response) => api(request, response, () => {
    response.writeHead(404).end();
  }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    store.close();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test("accepts consented local intake writes and protects record reads with the admin session", async (t) => {
  const baseUrl = await startApi(t);
  const saveResponse = await fetch(`${baseUrl}/api/local/intakes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validIntake({ gender: "Non-binary" }))
  });
  assert.equal(saveResponse.status, 201);
  const saved = await saveResponse.json();

  const lockedResponse = await fetch(`${baseUrl}/api/local/intakes`);
  assert.equal(lockedResponse.status, 401);
  const lockedDeleteResponse = await fetch(`${baseUrl}/api/local/intakes/${saved.id}`, {
    method: "DELETE"
  });
  assert.equal(lockedDeleteResponse.status, 401);

  const loginResponse = await fetch(`${baseUrl}/api/local/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: adminUsername, password: adminPassword })
  });
  assert.equal(loginResponse.status, 200);
  assert.match(loginResponse.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  const cookie = loginResponse.headers.get("set-cookie").split(";")[0];

  const recordsResponse = await fetch(`${baseUrl}/api/local/intakes`, { headers: { Cookie: cookie } });
  assert.equal(recordsResponse.status, 200);
  const records = await recordsResponse.json();
  assert.equal(records.records.length, 1);
  assert.equal(records.records[0].id, saved.id);
  assert.equal(records.records[0].gender, "Non-binary");

  const deleteResponse = await fetch(`${baseUrl}/api/local/intakes/${saved.id}`, {
    method: "DELETE",
    headers: { Cookie: cookie }
  });
  assert.equal(deleteResponse.status, 200);
  const emptyResponse = await fetch(`${baseUrl}/api/local/intakes`, { headers: { Cookie: cookie } });
  assert.deepEqual((await emptyResponse.json()).records, []);

  const logoutResponse = await fetch(`${baseUrl}/api/local/session`, {
    method: "DELETE",
    headers: { Cookie: cookie }
  });
  assert.equal(logoutResponse.status, 200);
  const relockedResponse = await fetch(`${baseUrl}/api/local/intakes`, { headers: { Cookie: cookie } });
  assert.equal(relockedResponse.status, 401);
});

test("rejects missing consent and cross-origin writes", async (t) => {
  const baseUrl = await startApi(t);
  const noConsent = await fetch(`${baseUrl}/api/local/intakes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validIntake({ consent: false }))
  });
  assert.equal(noConsent.status, 400);

  const crossOrigin = await fetch(`${baseUrl}/api/local/intakes`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://attacker.example"
    },
    body: JSON.stringify(validIntake())
  });
  assert.equal(crossOrigin.status, 403);
});

test("requires the configured admin username and temporarily blocks failed logins", async (t) => {
  const baseUrl = await startApi(t);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await fetch(`${baseUrl}/api/local/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: adminUsername, password: "incorrect" })
    });
    assert.equal(response.status, 401);
  }
  const blockedResponse = await fetch(`${baseUrl}/api/local/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: adminUsername, password: adminPassword })
  });
  assert.equal(blockedResponse.status, 429);
});

test("rejects a correct password paired with the wrong admin username", async (t) => {
  const baseUrl = await startApi(t);
  const response = await fetch(`${baseUrl}/api/local/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "not-admin", password: adminPassword })
  });
  assert.equal(response.status, 401);
});

test("allows an authenticated administrator to delete all check-ins", async (t) => {
  const baseUrl = await startApi(t);
  await fetch(`${baseUrl}/api/local/intakes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validIntake())
  });
  await fetch(`${baseUrl}/api/local/intakes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validIntake({ preferredName: "Second User" }))
  });

  const loginResponse = await fetch(`${baseUrl}/api/local/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: adminUsername, password: adminPassword })
  });
  const cookie = loginResponse.headers.get("set-cookie").split(";")[0];

  const deleteResponse = await fetch(`${baseUrl}/api/local/intakes`, {
    method: "DELETE",
    headers: { Cookie: cookie }
  });
  assert.equal(deleteResponse.status, 200);
  assert.equal((await deleteResponse.json()).count, 2);

  const recordsResponse = await fetch(`${baseUrl}/api/local/intakes`, { headers: { Cookie: cookie } });
  assert.deepEqual((await recordsResponse.json()).records, []);
});
