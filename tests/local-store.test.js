import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { createLocalStore } from "../local-store.js";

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

test("stores consented check-ins without an address and expires them after 30 days", () => {
  const store = createLocalStore(":memory:");
  try {
    const now = new Date("2026-12-01T10:00:00.000Z");
    const saved = store.save(validIntake(), now);
    const [record] = store.list(now);

    assert.equal(record.id, saved.id);
    assert.equal(record.preferredName, "Test User");
    assert.equal(record.age, 35);
    assert.equal(record.gender, null);
    assert.equal(record.symptoms, "A test symptom");
    assert.equal(record.createdAt, now.toISOString());
    assert.equal(new Date(record.expiresAt).getTime() - now.getTime(), 30 * 24 * 60 * 60 * 1000 + 2 * 60 * 1000);
    assert.equal("address" in record, false);
    assert.deepEqual(store.list(new Date("2027-01-01T10:03:00.000Z")), []);
  } finally {
    store.close();
  }
});

test("stores optional gender identity and validates its length and type", () => {
  const store = createLocalStore(":memory:");
  try {
    const saved = store.save(validIntake({ gender: "Non-binary" }));
    assert.equal(store.list()[0].gender, "Non-binary");
    assert.ok(saved.id);
    assert.equal(store.list().length, 1);
    assert.throws(() => store.save(validIntake({ gender: "x".repeat(81) })), /80 characters or fewer/);
    assert.throws(() => store.save(validIntake({ gender: 12 })), /must be text/);
  } finally {
    store.close();
  }
});

test("stores and validates current medicines and allergies", () => {
  const store = createLocalStore(":memory:");
  try {
    store.save(validIntake({ medications: "Aspirin", allergies: "Penicillin" }));
    const [record] = store.list();
    assert.equal(record.medications, "Aspirin");
    assert.equal(record.allergies, "Penicillin");
    assert.throws(() => store.save(validIntake({ medications: "x".repeat(501) })), /500 characters or fewer/);
    assert.throws(() => store.save(validIntake({ allergies: 12 })), /must be text/);
  } finally {
    store.close();
  }
});

test("adds the optional gender column to an existing local database", () => {
  const directory = mkdtempSync(join(tmpdir(), "carepath-gender-migration-"));
  const databasePath = join(directory, "legacy.sqlite");
  let store;
  try {
    const legacyDatabase = new DatabaseSync(databasePath);
    legacyDatabase.exec(`
      CREATE TABLE intakes (
        id TEXT PRIMARY KEY NOT NULL,
        preferred_name TEXT NOT NULL CHECK(length(preferred_name) BETWEEN 1 AND 80),
        age INTEGER NOT NULL CHECK(age BETWEEN 0 AND 120),
        phone TEXT CHECK(phone IS NULL OR length(phone) BETWEEN 1 AND 30),
        symptoms TEXT NOT NULL CHECK(length(symptoms) BETWEEN 1 AND 1000),
        duration TEXT NOT NULL CHECK(duration IN ('today', 'few-days', 'week', 'longer', 'unsure')),
        severity TEXT NOT NULL CHECK(severity IN ('mild', 'moderate', 'severe')),
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      ) STRICT;
      INSERT INTO intakes
        (id, preferred_name, age, phone, symptoms, duration, severity, created_at, expires_at)
      VALUES
        ('legacy-record', 'Existing User', 40, NULL, 'Existing symptom', 'today', 'mild',
          '2026-12-01T10:00:00.000Z', '2027-01-01T10:00:00.000Z');
    `);
    legacyDatabase.close();

    store = createLocalStore(databasePath);
    const [existingRecord] = store.list(new Date("2026-12-15T10:00:00.000Z"));
    assert.equal(existingRecord.id, "legacy-record");
    assert.equal(existingRecord.gender, null);

    store.save(validIntake({ gender: "Woman" }), new Date("2026-12-15T10:00:00.000Z"));
    assert.equal(store.list(new Date("2026-12-15T10:00:00.000Z"))[0].gender, "Woman");
  } finally {
    store?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("rejects missing consent, invalid ages, and unsupported personal fields", () => {
  const store = createLocalStore(":memory:");
  try {
    assert.throws(() => store.save(validIntake({ consent: false })), /Consent is required/);
    assert.throws(() => store.save(validIntake({ age: 35.5 })), /whole number/);
    assert.throws(() => store.save(validIntake({ age: 121 })), /whole number/);
    assert.throws(() => store.save(validIntake({ address: "Example Street" })), /unsupported field/);
    assert.throws(() => store.save(validIntake({ phone: "555-0100" })), /unsupported field/);
    assert.deepEqual(store.list(), []);
  } finally {
    store.close();
  }
});

test("deletes every stored check-in for the administrator", () => {
  const store = createLocalStore(":memory:");
  try {
    store.save(validIntake());
    store.save(validIntake({ preferredName: "Second User" }));
    assert.equal(store.list().length, 2);
    assert.equal(store.clear(), 2);
    assert.deepEqual(store.list(), []);
  } finally {
    store.close();
  }
});
