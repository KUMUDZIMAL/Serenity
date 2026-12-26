const statusEl = document.getElementById("status");
const savedEl = document.getElementById("saved");
const domainInputs = Array.from(document.querySelectorAll("[data-domain]"));

const fields = {
  enabled: document.getElementById("enabled"),
  nightlyTime: document.getElementById("nightlyTime"),
  language: document.getElementById("language"),
  screenLimitMinutes: document.getElementById("screenLimitMinutes"),
  dailyLimitMinutes: document.getElementById("dailyLimitMinutes"),
  quietStart: document.getElementById("quietStart"),
  quietEnd: document.getElementById("quietEnd"),
  concernDetection: document.getElementById("concernDetection"),
  sendQueryToAI: document.getElementById("sendQueryToAI"),
  useJournalMemory: document.getElementById("useJournalMemory"),
};

function setStatus(text, isError = false) {
  statusEl.textContent = text || "";
  statusEl.classList.toggle("error", Boolean(isError));
}

async function send(message) {
  return chrome.runtime.sendMessage(message);
}

function render(settings) {
  fields.enabled.checked = settings.enabled !== false;
  fields.nightlyTime.value = settings.nightlyTime || "21:30";
  fields.language.value = settings.language || "hinglish";
  fields.screenLimitMinutes.value = settings.screenLimitMinutes ?? 60;
  fields.dailyLimitMinutes.value = settings.dailyLimitMinutes ?? 240;
  fields.quietStart.value = settings.quietHours?.start || "23:00";
  fields.quietEnd.value = settings.quietHours?.end || "07:00";
  fields.concernDetection.checked = settings.concernDetection !== false;
  fields.sendQueryToAI.checked = settings.sendQueryToAI === true;
  fields.useJournalMemory.checked = settings.useJournalMemory !== false;

  const domains = new Set(settings.monitoredDomains || []);
  for (const input of domainInputs) input.checked = domains.has(input.dataset.domain);
}

async function load() {
  setStatus("Loading…");
  const response = await send({ type: "api", method: "GET", path: "/api/extension/settings" });
  if (!response || response.status === 401) {
    setStatus("Sign in to Therafix on localhost:3100 first", true);
    return;
  }
  if (response.status !== 200 || !response.data?.settings) {
    setStatus("Could not load settings", true);
    return;
  }
  render(response.data.settings);
  setStatus("");
}

async function save() {
  const body = {
    enabled: fields.enabled.checked,
    nightlyTime: fields.nightlyTime.value || "21:30",
    language: fields.language.value,
    screenLimitMinutes: Number(fields.screenLimitMinutes.value),
    dailyLimitMinutes: Number(fields.dailyLimitMinutes.value),
    quietHours: {
      start: fields.quietStart.value || "23:00",
      end: fields.quietEnd.value || "07:00",
    },
    concernDetection: fields.concernDetection.checked,
    sendQueryToAI: fields.sendQueryToAI.checked,
    useJournalMemory: fields.useJournalMemory.checked,
    monitoredDomains: domainInputs
      .filter((input) => input.checked)
      .map((input) => input.dataset.domain),
  };

  setStatus("Saving…");
  const response = await send({
    type: "api",
    method: "PUT",
    path: "/api/extension/settings",
    body,
  });

  if (!response || response.status !== 200) {
    setStatus("Could not save settings", true);
    return;
  }

  render(response.data.settings);
  setStatus("");
  savedEl.textContent = "Saved";
  setTimeout(() => {
    savedEl.textContent = "";
  }, 1800);

  await send({ type: "refreshSettings" });
}

document.getElementById("save").addEventListener("click", save);
document.getElementById("open").addEventListener("click", () => {
  send({ type: "openApp", href: "/dashboard" });
});

load();
