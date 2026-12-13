import assert from "node:assert/strict";
import { test } from "node:test";
import { getGuidance, TRIAGE_SAFETY_NOTE } from "../triage.js";

test("flags emergency warning phrases for immediate professional help", () => {
  for (const symptom of [
    "I have chest pain",
    "I cannot breathe",
    "my face drooped and speech is slurred",
    "someone is unconscious",
    "I am having a seizure",
    "there is heavy bleeding",
    "my throat is closing in a severe allergic reaction",
    "I may have taken an overdose",
    "I have a sudden severe headache",
    "I want to kill myself",
    "I am coughing up blood",
    "I am unable to move my arm",
    "I have severe abdominal pain",
    "I am bleeding in pregnancy",
    "I have anaphylaxis",
    "the pain is 10 out of 10"
  ]) {
    const guidance = getGuidance(symptom, "today", "mild");
    assert.equal(guidance.level, "urgent", symptom);
    assert.match(guidance.summary, /emergency department|emergency number/i);
  }
});

test("recommends prompt assessment for severe or prolonged symptoms", () => {
  assert.equal(getGuidance("A mild rash", "today", "severe").level, "soon");
  assert.equal(getGuidance("A mild rash", "longer", "mild").level, "soon");
});

test("keeps routine advice cautious and leaves test decisions to clinicians", () => {
  const guidance = getGuidance("mild headache", "today", "mild");

  assert.equal(guidance.level, "routine");
  assert.match(guidance.summary, /can.t identify a cause/i);
  assert.ok(guidance.tests.every((item) => /healthcare professional|clinician/i.test(item)));
  assert.match(TRIAGE_SAFETY_NOTE, /not clinically validated/i);
  assert.match(TRIAGE_SAFETY_NOTE, /may miss important symptoms/i);
});

test("only suggests test discussions in clinician-guided language", () => {
  const guidance = getGuidance("fever and cough", "few-days", "mild");
  assert.ok(guidance.tests.some((item) => /clinician/i.test(item)));
});

test("includes medicine and allergy context without giving dosing advice", () => {
  const guidance = getGuidance(
    "mild headache",
    "today",
    "mild",
    "Aspirin",
    "Penicillin"
  );
  assert.ok(guidance.actions.every((item) => !/\b\d+\s*(mg|ml)\b/i.test(item)));
  assert.ok(guidance.actions.some((item) => /medicine interactions|medicines and allergies/i.test(item)));
});

test("treats affirmative structured emergency answers as urgent", () => {
  const guidance = getGuidance("mild headache", "today", "mild", "", "", {
    breathing: true,
    neurologic: false
  });
  assert.equal(guidance.level, "urgent");
});
