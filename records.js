const loginForm = document.querySelector("#local-records-login");
const usernameInput = document.querySelector("#local-records-username");
const passwordInput = document.querySelector("#local-records-password");
const statusMessage = document.querySelector("#local-records-status");
const recordsList = document.querySelector("#local-records-list");
const signOutButton = document.querySelector("#local-records-sign-out");
const deleteAllButton = document.querySelector("#local-records-delete-all");

const durationLabels = {
  today: "Started today",
  "few-days": "A few days",
  week: "About a week",
  longer: "More than a week",
  unsure: "Not sure"
};

function setAuthenticated(authenticated) {
  loginForm.hidden = authenticated;
  signOutButton.hidden = !authenticated;
  deleteAllButton.hidden = !authenticated;
}

function makeRecordCard(record) {
  const card = document.createElement("article");
  card.className = "saved-record-card";
  const title = document.createElement("h3");
  const date = new Date(record.createdAt);
  title.textContent = `${record.preferredName} · ${Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString()}`;
  const details = document.createElement("p");
  details.textContent = `Age: ${record.age}${record.gender ? ` · Gender identity: ${record.gender}` : ""}${record.phone ? ` · Phone: ${record.phone}` : ""}`;
  const medicationDetails = document.createElement("p");
  medicationDetails.textContent = `Current medicines: ${record.medications || "Not provided"} · Allergies: ${record.allergies || "Not provided"}`;
  const symptoms = document.createElement("p");
  symptoms.textContent = record.symptoms;
  const summary = document.createElement("p");
  summary.className = "saved-record-summary";
  summary.textContent = `Duration: ${durationLabels[record.duration] ?? "Unknown"} · Severity: ${record.severity}`;
  const deleteButton = document.createElement("button");
  deleteButton.className = "clear-button";
  deleteButton.type = "button";
  deleteButton.textContent = "Delete record";
  deleteButton.addEventListener("click", async () => {
    if (!window.confirm("Permanently delete this local check-in?")) return;
    deleteButton.disabled = true;
    try {
      const response = await fetch(`/api/local/intakes/${encodeURIComponent(record.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not delete the record.");
      await loadRecords();
    } catch (error) {
      statusMessage.textContent = `Deleting the record failed. ${error.message}`;
      deleteButton.disabled = false;
    }
  });
  card.append(title, details, medicationDetails, symptoms, summary, deleteButton);
  return card;
}

async function loadRecords() {
  statusMessage.textContent = "Loading saved check-ins…";
  recordsList.replaceChildren();
  try {
    const response = await fetch("/api/local/intakes", { cache: "no-store" });
    const result = await response.json();
    if (response.status === 401) {
      setAuthenticated(false);
      statusMessage.textContent = "Enter the admin username and password to continue.";
      return;
    }
    if (!response.ok) throw new Error(result.error ?? "Could not load local check-ins.");
    setAuthenticated(true);
    if (result.records.length === 0) {
      statusMessage.textContent = "No local check-ins are stored yet.";
      return;
    }
    statusMessage.textContent = `Showing ${result.records.length} most recent check-ins. Records expire after 30 days.`;
    for (const record of result.records) recordsList.append(makeRecordCard(record));
  } catch (error) {
    setAuthenticated(false);
    statusMessage.textContent = `Loading saved check-ins failed. ${error.message}`;
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = loginForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  statusMessage.textContent = "Checking password…";
  try {
    const response = await fetch("/api/local/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: usernameInput.value, password: passwordInput.value })
    });
    const result = await response.json();
    passwordInput.value = "";
    if (!response.ok) throw new Error(result.error ?? "Could not unlock local records.");
    await loadRecords();
  } catch (error) {
    passwordInput.value = "";
    statusMessage.textContent = `Unlocking records failed. ${error.message}`;
  } finally {
    submitButton.disabled = false;
  }
});

signOutButton.addEventListener("click", async () => {
  try {
    const response = await fetch("/api/local/session", { method: "DELETE" });
    if (!response.ok) throw new Error("Could not lock local records.");
    recordsList.replaceChildren();
    setAuthenticated(false);
    statusMessage.textContent = "Local records are locked.";
  } catch (error) {
    statusMessage.textContent = `Locking records failed. ${error.message}`;
  }
});

deleteAllButton.addEventListener("click", async () => {
  if (!window.confirm("Permanently delete every saved local check-in?")) return;
  deleteAllButton.disabled = true;
  statusMessage.textContent = "Deleting all local check-ins…";
  try {
    const response = await fetch("/api/local/intakes", { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not delete local check-ins.");
    recordsList.replaceChildren();
    statusMessage.textContent = `Deleted ${result.count} local check-in${result.count === 1 ? "" : "s"}.`;
  } catch (error) {
    statusMessage.textContent = `Deleting all records failed. ${error.message}`;
  } finally {
    deleteAllButton.disabled = false;
  }
});

loadRecords();
