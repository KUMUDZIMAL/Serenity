const API_BASE = "http://localhost:3100";
const FLUSH_ALARM = "therafix-flush";
const STATUS_ALARM = "therafix-status";
const NIGHTLY_ALARM = "therafix-nightly";
const WEEKLY_ALARM = "therafix-weekly";

const DEFAULT_SETTINGS = {
  enabled: true,
  screenLimitMinutes: 60,
  dailyLimitMinutes: 240,
  monitoredDomains: [
    "youtube.com",
    "instagram.com",
    "facebook.com",
    "x.com",
    "twitter.com",
    "reddit.com",
    "netflix.com",
    "tiktok.com",
    "snapchat.com",
  ],
  quietHours: { start: "23:00", end: "07:00" },
  nightlyTime: "21:30",
  concernDetection: true,
  sendQueryToAI: false,
  useJournalMemory: true,
  language: "hinglish",
};

const SEARCH_HOSTS = [
  "google.com",
  "google.co.in",
  "bing.com",
  "duckduckgo.com",
  "search.brave.com",
  "youtube.com",
];

function todayKey(now = new Date()) {
  const date = new Date(now);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

async function ensureSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  if (!settings) await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
}

async function getToken(force = false) {
  if (!force) {
    const { token } = await chrome.storage.local.get("token");
    if (token) return token;
  }
  try {
    const cookie = await chrome.cookies.get({ url: `${API_BASE}/`, name: "token" });
    if (cookie?.value) {
      await chrome.storage.local.set({ token: cookie.value });
      return cookie.value;
    }
  } catch (error) {
    console.warn("[therafix] could not read auth cookie", error);
  }
  return null;
}

async function apiFetch(path, { method = "GET", body } = {}) {
  const call = async (token) =>
    fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      credentials: "omit",
    });

  let token = await getToken();
  let response = await call(token);
  if (response.status === 401) {
    token = await getToken(true);
    response = await call(token);
  }
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

async function apiRequest(path, options) {
  const { status, data } = await apiFetch(path, options);
  if (status >= 400) {
    const error = new Error(`HTTP ${status}`);
    error.status = status;
    error.data = data;
    throw error;
  }
  return data;
}

function nextOccurrence(timeString) {
  const [hoursRaw, minutesRaw] = String(timeString || "21:30").split(":");
  const hours = Number(hoursRaw);
  const minutes = Number(minutesRaw);
  const now = new Date();
  const target = new Date(now);
  target.setHours(Number.isFinite(hours) ? hours : 21, Number.isFinite(minutes) ? minutes : 30, 0, 0);
  if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
  return target.getTime();
}

function nextWeekly() {
  const now = new Date();
  const target = new Date(now);
  const day = target.getDay();
  const daysUntilMonday = (8 - day) % 7 || 7;
  target.setDate(target.getDate() + daysUntilMonday);
  target.setHours(10, 0, 0, 0);
  return target.getTime();
}

async function scheduleAlarms() {
  await chrome.alarms.create(FLUSH_ALARM, { periodInMinutes: 2 });
  await chrome.alarms.create(STATUS_ALARM, { periodInMinutes: 10 });
  const settings = await getSettings();
  await chrome.alarms.create(NIGHTLY_ALARM, { when: nextOccurrence(settings.nightlyTime) });
  await chrome.alarms.create(WEEKLY_ALARM, { when: nextWeekly() });
}

async function refreshSettings() {
  try {
    const { status, data } = await apiFetch("/api/extension/status");
    if (status === 200 && data?.settings) {
      const { settings } = await chrome.storage.local.get("settings");
      await chrome.storage.local.set({ settings: { ...DEFAULT_SETTINGS, ...settings, ...data.settings } });
      await scheduleAlarms();
    }
  } catch (error) {
    console.warn("[therafix] settings refresh failed", error);
  }
}

async function accumulate(domain, seconds) {
  if (!domain || !Number.isFinite(seconds) || seconds <= 0) return;
  const key = `screen:${todayKey()}`;
  const stored = await chrome.storage.local.get(key);
  const bucket = stored[key] || {};
  bucket[domain] = (bucket[domain] || 0) + seconds;
  await chrome.storage.local.set({ [key]: bucket });
}

async function notify(title, message, href) {
  const id = `therafix-${Date.now()}`;
  const { notifMap } = await chrome.storage.local.get("notifMap");
  await chrome.storage.local.set({ notifMap: { ...(notifMap || {}), [id]: href || "/dashboard" } });
  await chrome.notifications.create(id, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: String(title || "Therafix").slice(0, 60),
    message: String(message || "").slice(0, 200),
    priority: 1,
  });
}

async function openApp(href) {
  const url = `${API_BASE}${href || "/dashboard"}`;
  await chrome.tabs.create({ url });
}

function isSupportedUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return [...DEFAULT_SETTINGS.monitoredDomains, ...SEARCH_HOSTS].some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

async function ensureInjected(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: "ping" });
    if (response?.ok) return true;
  } catch {
    /* content script not present yet */
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    return true;
  } catch (error) {
    console.warn("[therafix] could not inject content script", error);
    return false;
  }
}

async function testOverlay() {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const tab = tabs[0];
  if (!tab?.id) return { ok: false, reason: "no_tab" };
  const injected = await ensureInjected(tab.id);
  if (!injected) return { ok: false, reason: "inject_failed" };
  await new Promise((resolve) => setTimeout(resolve, 200));
  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: "showNudge",
      nudge: {
        title: "Therafix yahan hai",
        message:
          "Ye ek test card hai. Asli support card bhi aise hi dikhega — heavy search ya zyada screen time par.",
        ctaLabel: "Open Calm Corner",
        ctaHref: "/calm",
      },
    });
    return { ok: true };
  } catch (error) {
    console.warn("[therafix] test overlay message failed", error);
    return { ok: false, reason: "message_failed" };
  }
}

async function deliverNudge(nudge) {
  if (!nudge) return;
  if (nudge.type === "nightly") {
    await notify(nudge.title, nudge.message, nudge.ctaHref);
    return;
  }
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const tab = tabs[0];
  if (tab?.id && tab.url && /^https?:/.test(tab.url)) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "showNudge", nudge });
      return;
    } catch {
      /* no content script on this tab */
    }
  }
  await notify(nudge.title, nudge.message, nudge.ctaHref);
}

async function requestNudgeRaw(type, payload, extra = {}) {
  try {
    return await apiRequest("/api/extension/nudge", {
      method: "POST",
      body: { ...extra, type, payload },
    });
  } catch (error) {
    console.warn(`[therafix] nudge request (${type}) failed`, error);
    return null;
  }
}

async function requestNudge(type, payload) {
  const data = await requestNudgeRaw(type, payload);
  if (!data) return null;
  if (data.crisis) {
    await notify("Support is here", "Tap to see immediate support options.", "/calm");
    return data;
  }
  if (data.shouldNudge && data.nudge) await deliverNudge(data.nudge);
  return data;
}

async function flushScreen() {
  const date = todayKey();
  const key = `screen:${date}`;
  const stored = await chrome.storage.local.get(key);
  const bucket = stored[key] || {};
  const domains = Object.entries(bucket)
    .map(([domain, seconds]) => ({ domain, seconds: Math.round(seconds) }))
    .filter((item) => item.seconds > 0);
  const totalActiveSec = domains.reduce((sum, item) => sum + item.seconds, 0);
  if (totalActiveSec <= 0) return;

  try {
    await apiRequest("/api/extension/screen-time", {
      method: "POST",
      body: { date, totalActiveSec, domains },
    });
  } catch (error) {
    console.warn("[therafix] screen time flush failed", error);
    return;
  }

  const settings = await getSettings();
  if (!settings.enabled) return;

  const limit = settings.screenLimitMinutes || 60;
  const totalMinutes = Math.round(totalActiveSec / 60);
  const storedState = await chrome.storage.local.get("nudgeState");
  const state =
    storedState.nudgeState && storedState.nudgeState.date === date
      ? storedState.nudgeState
      : { date, lastHit: 0, lastAt: 0 };

  const crossed = totalMinutes >= limit && totalMinutes >= (state.lastHit || 0) + 30;
  const cooled = Date.now() - (state.lastAt || 0) > 45 * 60 * 1000;
  if (!crossed || !cooled) return;

  await chrome.storage.local.set({
    nudgeState: { date, lastHit: totalMinutes, lastAt: Date.now() },
  });

  const top = [...domains].sort((a, b) => b.seconds - a.seconds)[0];
  await requestNudge("screen_time", {
    minutes: totalMinutes,
    limitMinutes: limit,
    topDomain: top?.domain,
    topDomainMinutes: top ? Math.round(top.seconds / 60) : 0,
  });
}

async function runNightly() {
  const settings = await getSettings();
  if (!settings.enabled) return;

  let status = null;
  try {
    status = await apiRequest("/api/extension/status");
  } catch (error) {
    console.warn("[therafix] nightly status failed", error);
  }

  const payload = {
    date: todayKey(),
    moodLogged: Boolean(status?.moodLogged),
    wellnessLogged: Boolean(status?.wellnessLogged),
    screenMinutes: status?.screenMinutes ?? 0,
  };

  const data = await requestNudge("nightly", payload);
  const bothLogged = payload.moodLogged && payload.wellnessLogged;
  if ((!data || !data.shouldNudge) && !bothLogged && !data?.crisis) {
    await notify(
      "Aaj ka check-in",
      "Mood ya sleep/water log karna baaki hai. Do minute kaafi hain.",
      "/dashboard"
    );
  }
}

async function runWeekly() {
  const settings = await getSettings();
  if (!settings.enabled) return;
  try {
    const data = await apiRequest("/api/extension/insight");
    if (data?.reflection) {
      await chrome.storage.local.set({ latestReflection: data.reflection });
      await notify("Weekly reflection ready", data.reflection.headline, "/dashboard");
    }
  } catch (error) {
    console.warn("[therafix] weekly reflection failed", error);
  }
}

async function previewNightly() {
  const settings = await getSettings();
  if (!settings.enabled) return { ok: false, reason: "disabled" };

  let status = null;
  try {
    status = await apiRequest("/api/extension/status");
  } catch (error) {
    console.warn("[therafix] preview status failed", error);
  }

  const payload = {
    date: todayKey(),
    moodLogged: Boolean(status?.moodLogged),
    wellnessLogged: Boolean(status?.wellnessLogged),
    screenMinutes: status?.screenMinutes ?? 0,
  };

  const data = await requestNudgeRaw("nightly", payload, { preview: true });
  if (!data) return { ok: false, reason: "api" };

  if (data.shouldNudge && data.nudge) {
    await notify(data.nudge.title, data.nudge.message, data.nudge.ctaHref);
    return { ok: true, nudge: data.nudge };
  }

  await notify(
    "Aaj ka check-in",
    "Mood ya sleep/water log karna baaki hai. Do minute kaafi hain.",
    "/dashboard"
  );
  return { ok: true, fallback: true };
}

async function handleSearch(query) {
  const settings = await getSettings();
  if (!settings.enabled || !settings.concernDetection) return { mode: "off" };
  if (!settings.sendQueryToAI) return { mode: "local" };

  const data = await requestNudgeRaw("search", { query });
  if (data?.crisis) return { mode: "crisis", content: data.content };
  if (data?.shouldNudge && data.nudge) return { mode: "nudge", nudge: data.nudge };
  return { mode: "none" };
}

async function handleMessage(message) {
  switch (message?.type) {
    case "activity":
      await accumulate(String(message.domain || ""), Number(message.seconds));
      return { ok: true };
    case "search":
      return handleSearch(String(message.query || "").slice(0, 300));
    case "api":
      return apiFetch(String(message.path || ""), {
        method: message.method || "GET",
        body: message.body,
      });
    case "openApp":
      await openApp(String(message.href || "/dashboard"));
      return { ok: true };
    case "openOptions":
      chrome.runtime.openOptionsPage();
      return { ok: true };
    case "testOverlay":
      return testOverlay();
    case "previewNightly":
      return previewNightly();
    case "refreshSettings":
      await refreshSettings();
      return { ok: true };
    default:
      return { ok: false };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((result) => sendResponse(result))
    .catch((error) => {
      console.warn("[therafix] message failed", error);
      sendResponse({ ok: false, error: String(error) });
    });
  return true;
});

chrome.runtime.onInstalled.addListener(async () => {
  await ensureSettings();
  await scheduleAlarms();
  await refreshSettings();
  await flushScreen();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureSettings();
  await scheduleAlarms();
  await refreshSettings();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === FLUSH_ALARM) await flushScreen();
  else if (alarm.name === STATUS_ALARM) await refreshSettings();
  else if (alarm.name === NIGHTLY_ALARM) {
    await runNightly();
    const settings = await getSettings();
    await chrome.alarms.create(NIGHTLY_ALARM, { when: nextOccurrence(settings.nightlyTime) });
  } else if (alarm.name === WEEKLY_ALARM) {
    await runWeekly();
    await chrome.alarms.create(WEEKLY_ALARM, { when: nextWeekly() });
  }
});

chrome.notifications.onClicked.addListener(async (notificationId) => {
  const { notifMap } = await chrome.storage.local.get("notifMap");
  const href = notifMap?.[notificationId] || "/dashboard";
  await openApp(href);
  await chrome.notifications.clear(notificationId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab?.url) return;
  if (!isSupportedUrl(tab.url)) return;
  ensureInjected(tabId).catch(() => {});
});
