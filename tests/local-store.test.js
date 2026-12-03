import assert from "node:assert/strict";
import { test } from "node:test";
import { createLocalStore } from "../local-store.js";

function validIntake(overrides = {}) {
  return {
    consent: true,
    preferredName: "Test User",
    age: 35,
    phone: "",
    symptoms: "A test symptom",
    duration: "today",
    severity: "mild",
    ...overrides
  };
}

test("stores consented check-ins without an address and expires them after 30 days", () => {
  const store = createLocalStore(":memory:");
  try {
    const now = new Date("2026-12-01T10:00:00.000Z");
    const saved = store.save(validIntake(), now);
    const [record] = store.list(now);

    assert.equal(record.id, saved.id);
    assert.equal(record.preferredName, "Test User");
    assert.equal(record.age, 35);
    assert.equal(record.phone, null);
    assert.equal(record.symptoms, "A test symptom");
    assert.equal(record.createdAt, now.toISOString());
    assert.equal(new Date(record.expiresAt).getTime() - now.getTime(), 30 * 24 * 60 * 60 * 1000 + 2 * 60 * 1000);
    assert.equal("address" in record, false);
    assert.deepEqual(store.list(new Date("2027-01-01T10:03:00.000Z")), []);
  } finally {
    store.close();
  }
});

test("rejects missing consent, invalid ages, and unsupported personal fields", () => {
  const store = createLocalStore(":memory:");
  try {
    assert.throws(() => store.save(validIntake({ consent: false })), /Consent is required/);
    assert.throws(() => store.save(validIntake({ age: 35.5 })), /whole number/);
    assert.throws(() => store.save(validIntake({ age: 121 })), /whole number/);
    assert.throws(() => store.save(validIntake({ address: "Example Street" })), /unsupported field/);
    assert.deepEqual(store.list(), []);
  } finally {
    store.close();
  }
});
