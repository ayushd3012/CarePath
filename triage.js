const emergencyPatterns = [
  /\b(chest pain|chest pressure|tightness in (my )?chest)\b/i,
  /\b(can't breathe|cannot breathe|trouble breathing|difficulty breathing|shortness of breath|gasping|blue lips)\b/i,
  /\b(face droop(?:ed|ing)?|one[- ]sided weakness|slurred speech|sudden confusion)\b/i,
  /\b(unconscious|not waking|fainting|seizure|heavy bleeding|severe allergic reaction|throat closing|overdose|poisoning)\b/i,
  /\b(sudden severe headache|worst headache|thunderclap headache|thoughts? of (suicide|killing myself)|want to (die|kill myself)|thinking about suicide|suicidal thoughts?|self[- ]harm)\b/i,
  /\b(coughing (up )?(blood|bright red blood)|vomiting blood|blood in (my )?(stool|urine)|passing out|collapse(?:d)?|cardiac arrest)\b/i,
  /\b(new weakness|cannot move|can't move|unable to move|paralysis|severe burn(?:s)?|serious head injury|head injury with confusion)\b/i,
  /\b(severe abdominal pain|pregnancy.{0,25}(bleeding|severe pain)|bleeding (in )?(pregnancy|while pregnant)|anaphylaxis)\b/i,
  /\b(pain (is|at) (10|ten) out of 10|10\/10 pain)\b/i
];

export const TRIAGE_SAFETY_NOTE = "This automated guide uses simple symptom rules. It is not clinically validated, cannot diagnose or rule out serious illness, and may miss important symptoms. Do not rely on it for treatment decisions. If symptoms are severe, rapidly worsening, or worrying, contact a qualified healthcare professional or local emergency services.";

export function getGuidance(symptoms, duration, severity, medications = "", allergies = "", emergencyScreen = {}) {
  const isEmergency = emergencyPatterns.some((pattern) => pattern.test(symptoms));
  const emergencyScreenSelected = emergencyScreen && typeof emergencyScreen === "object"
    && Object.values(emergencyScreen).some(Boolean);
  const needsEmergencyCare = isEmergency || emergencyScreenSelected;
  const needsPromptCare = severity === "severe" || duration === "longer";

  const medicineContext = typeof medications === "string" && medications.trim();
  const allergyContext = typeof allergies === "string" && allergies.trim();

  if (needsEmergencyCare) {
    return {
      level: "urgent",
      title: "Please seek emergency help now",
      summary: "The symptoms you mentioned can sometimes be signs of a serious emergency. Call your local emergency number or go to the nearest emergency department now. Do not drive yourself if you feel faint or unsafe.",
      actions: [
        "Ask someone nearby to stay with you and help contact emergency services.",
        "Tell the dispatcher or clinician exactly what you’re experiencing and when it started.",
        ...(medicineContext || allergyContext
          ? ["Include any medicines you take and allergies you know about. Do not delay emergency care to organize this information."]
          : [])
      ],
      tests: ["Don’t delay emergency care to arrange a test. A clinician will decide what assessment is needed."]
    };
  }

  if (needsPromptCare) {
    return {
      level: "soon",
      title: "Arrange a medical assessment soon",
      summary: "Because this feels severe or has lasted more than a week, contact a healthcare professional today or as soon as you can. If it worsens quickly or you feel unsafe, seek urgent care.",
      actions: [
        "Write down when it started, what makes it better or worse, and any medicines you take.",
        "If possible, ask someone you trust to help you arrange care.",
        "This guide cannot check medicine interactions or tell you to change doses. Share all medicines and allergies with a healthcare professional."
      ],
      tests: ["A clinician can decide whether an examination or tests are useful after hearing your symptoms. There isn’t enough information here to safely choose a test."]
    };
  }

  const mentionsFeverOrCough = /\b(fever|temperature|cough|sore throat|flu|cold)\b/i.test(symptoms);
  const mentionsStomach = /\b(nausea|vomit|vomiting|diarrh?ea|stomach|abdominal|belly)\b/i.test(symptoms);
  const possibleTests = [];
  if (mentionsFeverOrCough) {
    possibleTests.push("If a clinician thinks it fits your symptoms and local guidance, they may discuss a respiratory infection test (such as COVID-19 or flu).");
  }
  if (mentionsStomach) {
    possibleTests.push("Depending on the examination and how long this lasts, a clinician may consider checking hydration or deciding whether any further tests are needed.");
  }
  if (possibleTests.length === 0) {
    possibleTests.push("A healthcare professional can decide whether any tests are needed. Symptoms alone usually aren’t enough to choose a reliable test.");
  }

  return {
    level: "routine",
    title: "Monitor how you’re feeling and consider a care professional",
    summary: "From what you’ve shared, this guide can’t identify a cause. If symptoms persist, get worse, worry you, or affect your daily activities, contact a clinic or healthcare professional.",
    actions: [
      "Rest only if it is safe to do so and drink fluids if you can swallow normally. Avoid starting new medicines or treatments without checking they’re appropriate for you.",
      "Keep a note of your symptoms and any changes. Seek care sooner if you become significantly worse.",
      "This guide cannot check medicine interactions or provide dosing advice. Share all medicines and allergies with a healthcare professional."
    ],
    tests: possibleTests
  };
}
