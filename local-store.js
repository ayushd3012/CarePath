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

  const allowedFields = new Set(["consent", "preferredName", "age", "gender", "phone", "symptoms", "duration", "severity"]);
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
  const phone = input.phone === undefined || input.phone === "" ? null : input.phone;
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
  if (phone !== null && (typeof phone !== "string" || phone.trim().length === 0 || phone.trim().length > 30)) {
    throw new LocalIntakeValidationError("Phone number must be 1 to 30 characters when provided.");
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
    phone: phone?.trim() ?? null,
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

  const insertIntake = database.prepare(`
    INSERT INTO intakes (id, preferred_name, age, gender, phone, symptoms, duration, severity, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const deleteExpired = database.prepare("DELETE FROM intakes WHERE expires_at <= ?");
  const readRecentIntakes = database.prepare(`
    SELECT id, preferred_name, age, gender, phone, symptoms, duration, severity, created_at, expires_at
    FROM intakes
    ORDER BY created_at DESC
    LIMIT 100
  `);
  const deleteIntake = database.prepare("DELETE FROM intakes WHERE id = ?");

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
        intake.phone,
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
    close() {
      database.close();
    }
  };
}
