import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where
} from "firebase/firestore";

const projectId = "carepath-rules-test";
let testEnvironment;

before(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8")
    }
  });
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "appConfig", "retention"), { ttlReady: true });
  });
});

after(async () => {
  await testEnvironment?.cleanup();
});

function validIntake(ownerUid, overrides = {}) {
  return {
    ownerUid,
    preferredName: "Test User",
    age: 35,
    phone: "+1 555 0100",
    symptoms: "A test symptom",
    duration: "today",
    severity: "mild",
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000 + 2 * 60 * 1000)),
    ...overrides
  };
}

test("verified owner can create, query, read, and delete their intake", async () => {
  const db = testEnvironment.authenticatedContext("owner-1", { email_verified: true }).firestore();
  const intakeRef = doc(db, "intakes", "owner-record");

  await assertSucceeds(setDoc(intakeRef, validIntake("owner-1")));
  const results = await assertSucceeds(getDocs(query(collection(db, "intakes"), where("ownerUid", "==", "owner-1"))));
  assert.equal(results.size, 1);
  await assertSucceeds(getDoc(intakeRef));
  await assertSucceeds(deleteDoc(intakeRef));
});

test("unverified accounts cannot create check-ins", async () => {
  const db = testEnvironment.authenticatedContext("owner-1", { email_verified: false }).firestore();
  await assertFails(setDoc(doc(db, "intakes", "unverified"), validIntake("owner-1")));
});

test("records cannot be created until an administrator enables the TTL marker", async () => {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "appConfig", "retention"), { ttlReady: false });
  });

  const db = testEnvironment.authenticatedContext("owner-1", { email_verified: true }).firestore();
  await assertFails(setDoc(doc(db, "intakes", "ttl-disabled"), validIntake("owner-1")));
});

test("one user cannot read another user's check-in", async () => {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "intakes", "private-record"), validIntake("owner-1"));
  });

  const otherUserDb = testEnvironment.authenticatedContext("owner-2", { email_verified: true }).firestore();
  await assertFails(getDoc(doc(otherUserDb, "intakes", "private-record")));
  await assertFails(getDocs(collection(otherUserDb, "intakes")));
});

test("verified staff with the trusted careStaff claim can read patient records", async () => {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "intakes", "staff-visible"), validIntake("owner-1"));
  });

  const staffDb = testEnvironment.authenticatedContext("staff-1", {
    email_verified: true,
    careStaff: true
  }).firestore();
  await assertSucceeds(getDoc(doc(staffDb, "intakes", "staff-visible")));
  const results = await assertSucceeds(getDocs(collection(staffDb, "intakes")));
  assert.equal(results.size, 1);
});

test("rules require name and age, allow an optional phone, and reject addresses, invalid fields, updates, and extended expiry", async () => {
  const db = testEnvironment.authenticatedContext("owner-1", { email_verified: true }).firestore();
  const recordRef = doc(db, "intakes", "bad-record");

  await assertFails(setDoc(recordRef, validIntake("owner-1", { idProof: "document-image" })));
  for (const field of ["preferredName", "age"]) {
    const intakeMissingField = validIntake("owner-1");
    delete intakeMissingField[field];
    await assertFails(setDoc(doc(db, "intakes", `missing-${field}`), intakeMissingField));
  }
  const intakeWithoutPhone = validIntake("owner-1");
  delete intakeWithoutPhone.phone;
  await assertSucceeds(setDoc(doc(db, "intakes", "phone-optional"), intakeWithoutPhone));
  await assertFails(setDoc(doc(db, "intakes", "age-fractional"), validIntake("owner-1", { age: 35.5 })));
  await assertFails(setDoc(doc(db, "intakes", "age-out-of-range"), validIntake("owner-1", { age: 121 })));
  await assertFails(setDoc(doc(db, "intakes", "phone-empty"), validIntake("owner-1", { phone: "" })));
  await assertFails(setDoc(doc(db, "intakes", "address-not-accepted"), validIntake("owner-1", { address: "100 Example Street" })));
  await assertFails(setDoc(doc(db, "intakes", "expired-too-late"), validIntake("owner-1", {
    expiresAt: Timestamp.fromDate(new Date(Date.now() + 32 * 24 * 60 * 60 * 1000))
  })));

  await assertSucceeds(setDoc(recordRef, validIntake("owner-1")));
  await assertFails(setDoc(recordRef, validIntake("owner-1", { symptoms: "Changed after save" })));
});
