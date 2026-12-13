import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const retentionMs = 30 * 24 * 60 * 60 * 1000;
const allowedDurations = new Set(["today", "few-days", "week", "longer", "unsure"]);
const allowedSeverities = new Set(["mild", "moderate", "severe"]);

export class LocalIntakeValidationError extends Error {}

function validateIntake(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new LocalIntakeValidationError("Check-in data is required.");
  }

  const allowedFields = new Set(["consent", "preferredName", "age", "gender", "medications", "allergies", "symptoms", "duration", "severity"]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new LocalIntakeValidationError("The check-in contains an unsupported field.");
  }
  if (input.consent !== true) {
    throw new LocalIntakeValidationError("Consent is required before saving a check-in.");
  }

  const preferredName = typeof input.preferredName === "string" ? input.preferredName.trim() : "";
  const age = input.age;
  if (input.gender !== undefined && input.gender !== null && typeof input.gender !== "string") {
    throw new LocalIntakeValidationError("Gender identity must be text when provided.");
  }
  const gender = typeof input.gender === "string" ? input.gender.trim() || null : null;
  if (input.medications !== undefined && input.medications !== null && typeof input.medications !== "string") {
    throw new LocalIntakeValidationError("Current medicines must be text when provided.");
  }
  if (input.allergies !== undefined && input.allergies !== null && typeof input.allergies !== "string") {
    throw new LocalIntakeValidationError("Allergies must be text when provided.");
  }
  const medications = typeof input.medications === "string" ? input.medications.trim() || null : null;
  const allergies = typeof input.allergies === "string" ? input.allergies.trim() || null : null;
  const symptoms = typeof input.symptoms === "string" ? input.symptoms.trim() : "";
  if (!preferredName || preferredName.length > 80) {
    throw new LocalIntakeValidationError("Enter a name between 1 and 80 characters.");
  }
  if (!Number.isInteger(age) || age < 0 || age > 120) {
    throw new LocalIntakeValidationError("Age must be a whole number from 0 to 120.");
  }
  if (gender !== null && gender.length > 80) {
    throw new LocalIntakeValidationError("Gender identity must be 80 characters or fewer.");
  }
  if (medications !== null && medications.length > 500) {
    throw new LocalIntakeValidationError("Current medicines must be 500 characters or fewer.");
  }
  if (allergies !== null && allergies.length > 500) {
    throw new LocalIntakeValidationError("Allergies must be 500 characters or fewer.");
  }
  if (!symptoms || symptoms.length > 1000) {
    throw new LocalIntakeValidationError("Enter symptoms in 1 to 1000 characters.");
  }
  if (!allowedDurations.has(input.duration) || !allowedSeverities.has(input.severity)) {
    throw new LocalIntakeValidationError("Choose a supported duration and severity.");
  }

  return {
    preferredName,
    age,
    gender,
    medications,
    allergies,
    symptoms,
    duration: input.duration,
    severity: input.severity
  };
}

export function createLocalStore(databasePath) {
  const database = new DatabaseSync(databasePath);
  database.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS intakes (
      id TEXT PRIMARY KEY NOT NULL,
      preferred_name TEXT NOT NULL CHECK(length(preferred_name) BETWEEN 1 AND 80),
      age INTEGER NOT NULL CHECK(age BETWEEN 0 AND 120),
      gender TEXT CHECK(gender IS NULL OR length(gender) BETWEEN 1 AND 80),
      phone TEXT CHECK(phone IS NULL OR length(phone) BETWEEN 1 AND 30),
      medications TEXT CHECK(medications IS NULL OR length(medications) BETWEEN 1 AND 500),
      allergies TEXT CHECK(allergies IS NULL OR length(allergies) BETWEEN 1 AND 500),
      symptoms TEXT NOT NULL CHECK(length(symptoms) BETWEEN 1 AND 1000),
      duration TEXT NOT NULL CHECK(duration IN ('today', 'few-days', 'week', 'longer', 'unsure')),
      severity TEXT NOT NULL CHECK(severity IN ('mild', 'moderate', 'severe')),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS intakes_created_at ON intakes(created_at DESC);
    CREATE INDEX IF NOT EXISTS intakes_expires_at ON intakes(expires_at);
  `);
  const intakeColumns = database.prepare("PRAGMA table_info(intakes)").all();
  if (!intakeColumns.some((column) => column.name === "gender")) {
    database.exec("ALTER TABLE intakes ADD COLUMN gender TEXT CHECK(gender IS NULL OR length(gender) BETWEEN 1 AND 80)");
  }
  if (!intakeColumns.some((column) => column.name === "medications")) {
    database.exec("ALTER TABLE intakes ADD COLUMN medications TEXT CHECK(medications IS NULL OR length(medications) BETWEEN 1 AND 500)");
  }
  if (!intakeColumns.some((column) => column.name === "allergies")) {
    database.exec("ALTER TABLE intakes ADD COLUMN allergies TEXT CHECK(allergies IS NULL OR length(allergies) BETWEEN 1 AND 500)");
  }

  const insertIntake = database.prepare(`
    INSERT INTO intakes (id, preferred_name, age, gender, phone, medications, allergies, symptoms, duration, severity, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const deleteExpired = database.prepare("DELETE FROM intakes WHERE expires_at <= ?");
  const readRecentIntakes = database.prepare(`
    SELECT id, preferred_name, age, gender, phone, medications, allergies, symptoms, duration, severity, created_at, expires_at
    FROM intakes
    ORDER BY created_at DESC
    LIMIT 100
  `);
  const deleteIntake = database.prepare("DELETE FROM intakes WHERE id = ?");
  const deleteAllIntakes = database.prepare("DELETE FROM intakes");

  function removeExpired(now) {
    deleteExpired.run(now.toISOString());
  }

  return {
    cleanup(now = new Date()) {
      removeExpired(now);
    },
    save(input, now = new Date()) {
      const intake = validateIntake(input);
      const id = randomUUID();
      const createdAt = now.toISOString();
      const expiresAt = new Date(now.getTime() + retentionMs + 2 * 60 * 1000).toISOString();
      removeExpired(now);
      insertIntake.run(
        id,
        intake.preferredName,
        intake.age,
        intake.gender,
        null,
        intake.medications,
        intake.allergies,
        intake.symptoms,
        intake.duration,
        intake.severity,
        createdAt,
        expiresAt
      );
      return { id, createdAt, expiresAt };
    },
    list(now = new Date()) {
      removeExpired(now);
      return readRecentIntakes.all().map((row) => ({
        id: row.id,
        preferredName: row.preferred_name,
        age: row.age,
        gender: row.gender,
        phone: row.phone,
        medications: row.medications,
        allergies: row.allergies,
        symptoms: row.symptoms,
        duration: row.duration,
        severity: row.severity,
        createdAt: row.created_at,
        expiresAt: row.expires_at
      }));
    },
    remove(id, now = new Date()) {
      removeExpired(now);
      return deleteIntake.run(id).changes > 0;
    },
    clear(now = new Date()) {
      removeExpired(now);
      return deleteAllIntakes.run().changes;
    },
    close() {
      database.close();
    }
  };
}
