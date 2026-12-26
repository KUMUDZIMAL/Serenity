const statusEl = document.getElementById("status");
const screenEl = document.getElementById("screen");
const moodEl = document.getElementById("mood");
const wellnessEl = document.getElementById("wellness");
const enabledEl = document.getElementById("enabled");
const concernEl = document.getElementById("concernDetection");
const sendQueryEl = document.getElementById("sendQueryToAI");
const reflectionEl = document.getElementById("reflection");
const reflectionHeadlineEl = document.getElementById("reflectionHeadline");
const reflectionSummaryEl = document.getElementById("reflectionSummary");

function setStatus(text, isError = false) {
  statusEl.textContent = text || "";
  statusEl.classList.toggle("error", Boolean(isError));
}

async function send(message) {
  return chrome.runtime.sendMessage(message);
}

function formatMinutes(minutes) {
  const value = Math.max(0, Math.round(Number(minutes) || 0));
  if (value < 60) return `${value}m`;
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function renderSettings(settings) {
  if (!settings) return;
  enabledEl.checked = settings.enabled !== false;
  concernEl.checked = settings.concernDetection !== false;
  sendQueryEl.checked = settings.sendQueryToAI === true;
}

async function loadStatus() {
  setStatus("Loading…");
  const response = await send({ type: "api", method: "GET", path: "/api/extension/status" });
  if (!response || response.status === 401) {
    setStatus("Sign in to Therafix on localhost:3100", true);
    screenEl.textContent = "—";
    return;
  }
  if (response.status !== 200 || !response.data) {
    setStatus("Could not load status", true);
    return;
  }

  const { screenMinutes, moodLogged, wellnessLogged, settings } = response.data;
  screenEl.textContent = formatMinutes(screenMinutes);
  moodEl.textContent = moodLogged ? "Mood logged" : "Mood ?";
  wellnessEl.textContent = wellnessLogged ? "Sleep logged" : "Sleep ?";
  moodEl.classList.toggle("on", Boolean(moodLogged));
  wellnessEl.classList.toggle("on", Boolean(wellnessLogged));
  renderSettings(settings);
  setStatus("");
}

async function saveToggle(field, value) {
  const response = await send({
    type: "api",
    method: "PUT",
    path: "/api/extension/settings",
    body: { [field]: value },
  });
  if (!response || response.status !== 200) {
    setStatus("Could not save change", true);
    await loadStatus();
    return;
  }
  setStatus("Saved");
  setTimeout(() => setStatus(""), 1200);
}

enabledEl.addEventListener("change", () => saveToggle("enabled", enabledEl.checked));
concernEl.addEventListener("change", () =>
  saveToggle("concernDetection", concernEl.checked)
);
sendQueryEl.addEventListener("change", () => saveToggle("sendQueryToAI", sendQueryEl.checked));

document.getElementById("refresh").addEventListener("click", loadStatus);
document.getElementById("open").addEventListener("click", () => {
  send({ type: "openApp", href: "/dashboard" });
});
document.getElementById("settings").addEventListener("click", () => {
  send({ type: "openOptions" });
});
document.getElementById("test").addEventListener("click", async () => {
  setStatus("Testing…");
  const result = await send({ type: "testOverlay" });
  if (result?.ok) {
    setStatus("Card page par dikhna chahiye");
    setTimeout(() => setStatus(""), 2500);
  } else if (result?.reason === "inject_failed") {
    setStatus("Is page par permission nahi mili — Site access check karo", true);
  } else {
    setStatus("Test fail — page refresh karke try karo", true);
  }
});
document.getElementById("previewNightly").addEventListener("click", async () => {
  setStatus("Reminder ban raha hai… 5-15 sec");
  await send({ type: "refreshSettings" });
  const result = await send({ type: "previewNightly" });
  if (result?.ok) {
    setStatus("Notification bhej diya — system tray dekho");
    setTimeout(() => setStatus(""), 4000);
  } else if (result?.reason === "disabled") {
    setStatus("Companion off hai — Settings me ON karo", true);
  } else {
    setStatus("Preview fail — dobara try karo", true);
  }
});

(async () => {
  const { latestReflection } = await chrome.storage.local.get("latestReflection");
  if (latestReflection?.headline) {
    reflectionHeadlineEl.textContent = latestReflection.headline;
    reflectionSummaryEl.textContent = latestReflection.summary || "";
    reflectionEl.classList.remove("hidden");
  }
  await loadStatus();
})();
