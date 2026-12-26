(() => {
  const CRISIS_TERMS = [
    "suicide",
    "kill myself",
    "killing myself",
    "end my life",
    "end it all",
    "self harm",
    "self-harm",
    "hurt myself",
    "overdose",
    "want to die",
    "better off dead",
    "no reason to live",
  ];

  const CONCERN_TERMS = [
    "depress",
    "anxiety",
    "panic attack",
    "insomnia",
    "cant sleep",
    "can't sleep",
    "eating disorder",
    "anorexia",
    "bulimia",
    "hopeless",
    "lonely",
    "burnout",
    "burn out",
    "breakup",
    "grief",
    "addiction",
    "ocd",
    "adhd",
    "suicidal thoughts",
    "self worth",
    "worthless",
  ];

  const SEARCH_HOSTS = ["google.com", "google.co.in", "bing.com", "duckduckgo.com", "search.brave.com", "youtube.com"];

  const CRISIS_TEXT = [
    "I hear how much pain you're in, and I'm really glad you said it out loud. I'm an AI, not a crisis counsellor — please reach out to someone trained right now:",
    "",
    "Emergency: dial 112 (India) or your local emergency number",
    "KIRAN Mental Health Helpline (India): 1800-599-0019 (24x7, toll-free)",
    "iCall (TISS): 9152987821 (Mon-Sat, 8am-10pm)",
    "AASRA (India): 9820466726 (24x7)",
    "",
    "If you can, reach out to a trusted person nearby and stay with someone.",
  ].join("\n");

  const host = location.hostname.replace(/^www\./, "");
  const isSearchHost = SEARCH_HOSTS.some((item) => host === item || host.endsWith(`.${item}`));

  let alive = true;

  function extensionAlive() {
    try {
      alive = Boolean(chrome.runtime?.id);
    } catch {
      alive = false;
    }
    return alive;
  }

  function safeSend(message) {
    if (!extensionAlive()) return Promise.resolve(null);
    try {
      const result = chrome.runtime.sendMessage(message);
      return result && typeof result.catch === "function"
        ? result.catch(() => null)
        : Promise.resolve(result);
    } catch {
      alive = false;
      return Promise.resolve(null);
    }
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function clearMarkdown(value) {
    return String(value || "").replace(/\*\*/g, "");
  }

  function showOverlay({ title, message, ctaLabel, ctaHref, variant }) {
    if (document.getElementById("therafix-overlay-host")) return;
    const container = document.createElement("div");
    container.id = "therafix-overlay-host";
    const shadow = container.attachShadow({ mode: "open" });

    const accent =
      variant === "crisis"
        ? "linear-gradient(135deg, #f87171, #fb7185)"
        : "linear-gradient(135deg, #a78bfa, #38bdf8)";
    const icon = variant === "crisis" ? "&#10084;" : "&#10024;";
    const primary = escapeHtml(ctaLabel || "Open Therafix");
    const href = escapeHtml(ctaHref || "/calm");

    shadow.innerHTML = `
      <style>
        .tf-wrap {
          position: fixed; right: 20px; bottom: 20px; width: 340px; max-width: calc(100vw - 32px);
          z-index: 2147483647; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
          color: #f5f3ff;
        }
        .tf-card {
          position: relative; border-radius: 20px; padding: 18px 18px 16px;
          background: rgba(22, 18, 36, 0.94); backdrop-filter: blur(18px);
          border: 1px solid rgba(167, 139, 250, 0.35);
          box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
          animation: tf-in 240ms ease-out;
        }
        @keyframes tf-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        .tf-bar { height: 4px; width: 44px; border-radius: 999px; background: ${accent}; margin-bottom: 12px; }
        .tf-head { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 15px; }
        .tf-icon { font-size: 16px; }
        .tf-msg { margin: 8px 0 14px; font-size: 13px; line-height: 1.55; color: rgba(245, 243, 255, 0.86); white-space: pre-line; }
        .tf-actions { display: flex; gap: 8px; align-items: center; }
        .tf-primary {
          flex: 1; border: 0; cursor: pointer; border-radius: 12px; padding: 10px 12px;
          font-size: 13px; font-weight: 600; color: #120f1d; background: ${accent};
        }
        .tf-secondary {
          border: 1px solid rgba(245, 243, 255, 0.2); cursor: pointer; border-radius: 12px;
          padding: 9px 12px; font-size: 13px; color: rgba(245, 243, 255, 0.8); background: transparent;
        }
        .tf-close {
          position: absolute; top: 10px; right: 12px; border: 0; background: transparent; cursor: pointer;
          color: rgba(245, 243, 255, 0.55); font-size: 18px; line-height: 1;
        }
      </style>
      <div class="tf-wrap">
        <div class="tf-card">
          <button class="tf-close" aria-label="Dismiss">&times;</button>
          <div class="tf-bar"></div>
          <div class="tf-head"><span class="tf-icon">${icon}</span><span>${escapeHtml(title)}</span></div>
          <div class="tf-msg">${escapeHtml(clearMarkdown(message))}</div>
          <div class="tf-actions">
            <button class="tf-primary">${primary}</button>
            <button class="tf-secondary">Later</button>
          </div>
        </div>
      </div>
    `;

    document.documentElement.appendChild(container);
    const close = () => container.remove();
    shadow.querySelector(".tf-close").addEventListener("click", close);
    shadow.querySelector(".tf-secondary").addEventListener("click", close);
    shadow.querySelector(".tf-primary").addEventListener("click", () => {
      safeSend({ type: "openApp", href });
      close();
    });
  }

  function localConcernOverlay() {
    showOverlay({
      title: "Lagta hai kuch heavy search kar rahe ho",
      message:
        "Jo bhi ho, aap akele nahi ho. Chaho to 2 minute ke liye ruk kar likh lo ya saans shaant karo — main saath hoon.",
      ctaLabel: "Talk it out",
      ctaHref: "/journal",
    });
  }

  function getQuery() {
    const params = new URLSearchParams(location.search);
    const query =
      params.get("q") || params.get("query") || params.get("p") || params.get("search_query");
    return query ? query.trim().slice(0, 300) : "";
  }

  function scanSearch() {
    if (!isSearchHost) return;
    const query = getQuery();
    if (!query) return;
    const lower = query.toLowerCase();
    const concernHit = CONCERN_TERMS.some((term) => lower.includes(term));
    console.info("[therafix] scan", {
      host,
      query,
      concernHit,
      settings: currentSettings,
    });
    const dismissedKey = `therafix-dismissed:${lower}`;
    if (sessionStorage.getItem(dismissedKey)) return;

    if (CRISIS_TERMS.some((term) => lower.includes(term))) {
      sessionStorage.setItem(dismissedKey, "1");
      showOverlay({
        title: "You're not alone right now",
        message: CRISIS_TEXT,
        ctaLabel: "Open Calm Corner",
        ctaHref: "/calm",
        variant: "crisis",
      });
      return;
    }

    if (!CONCERN_TERMS.some((term) => lower.includes(term))) return;

    const settings = currentSettings || {};
    if (settings.enabled === false || settings.concernDetection === false) return;

    sessionStorage.setItem(dismissedKey, "1");
    console.info("[therafix] concern match, showing support");

    if (settings.sendQueryToAI !== true) {
      localConcernOverlay();
      return;
    }

    safeSend({ type: "search", query })
      .then((result) => {
        if (!result) {
          localConcernOverlay();
          return;
        }
        if (result.mode === "crisis") {
          showOverlay({
            title: "You're not alone right now",
            message: result.content || CRISIS_TEXT,
            ctaLabel: "Open Calm Corner",
            ctaHref: "/calm",
            variant: "crisis",
          });
        } else if (result?.mode === "nudge" && result.nudge) {
          showOverlay({
            title: result.nudge.title,
            message: result.nudge.message,
            ctaLabel: result.nudge.ctaLabel,
            ctaHref: result.nudge.ctaHref,
          });
        } else {
          localConcernOverlay();
        }
      })
      .catch(() => {
        localConcernOverlay();
      });
  }

  function startTracking(domains) {
    const monitored = (domains || []).some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
    if (!monitored) return;

    let pending = 0;
    let last = Date.now();

    const flush = () => {
      if (pending >= 5) {
        safeSend({ type: "activity", domain: host, seconds: pending });
      }
      pending = 0;
    };

    const tick = setInterval(() => {
      if (!extensionAlive()) {
        clearInterval(tick);
        clearInterval(flushTimer);
        return;
      }
      const now = Date.now();
      const delta = Math.round((now - last) / 1000);
      last = now;
      if (document.visibilityState === "visible" && delta > 0 && delta < 120) {
        pending += delta;
      }
    }, 15000);

    const flushTimer = setInterval(flush, 30000);

    if (Array.isArray(window.__therafixTimers)) {
      window.__therafixTimers.forEach((timer) => clearInterval(timer));
    }
    window.__therafixTimers = [tick, flushTimer];
    document.addEventListener("visibilitychange", () => {
      flush();
      last = Date.now();
    });
    window.addEventListener("pagehide", flush);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "ping") {
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type === "evaluateSearch" && typeof message.query === "string") {
      scanSearch();
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type === "showNudge" && message.nudge) {
      showOverlay({
        title: message.nudge.title,
        message: message.nudge.message,
        ctaLabel: message.nudge.ctaLabel,
        ctaHref: message.nudge.ctaHref,
      });
    } else if (message?.type === "showCrisis") {
      showOverlay({
        title: "You're not alone right now",
        message: message.content || CRISIS_TEXT,
        ctaLabel: "Open Calm Corner",
        ctaHref: "/calm",
        variant: "crisis",
      });
    }
    return false;
  });

  let currentSettings = null;
  console.info("[therafix] content script loaded", { host, isSearchHost });

  try {
    chrome.storage.local.get("settings").then(({ settings }) => {
      currentSettings = settings || {};
      if (settings?.enabled === false) return;
      startTracking(settings?.monitoredDomains);
      scanSearch();
      window.addEventListener("popstate", scanSearch);
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.settings) {
        currentSettings = changes.settings.newValue || {};
        if (currentSettings.enabled === false) {
          document.getElementById("therafix-overlay-host")?.remove();
        }
      }
    });
  } catch {
    /* extension was reloaded; this stale script can stop here */
  }
})();
