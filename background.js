// FocusLock - Background Service Worker

let sessionActive = false;
let whitelistedDomains = [];
let sessionEndTime = null;

// Load state from storage on startup
chrome.storage.local.get(['sessionActive', 'whitelistedDomains', 'sessionEndTime'], (data) => {
  sessionActive = data.sessionActive || false;
  whitelistedDomains = data.whitelistedDomains || [];
  sessionEndTime = data.sessionEndTime || null;

  // If session was active and still has time remaining, restore it
  if (sessionActive && sessionEndTime) {
    const remaining = sessionEndTime - Date.now();
    if (remaining > 0) {
      chrome.alarms.create('focusSessionEnd', { delayInMinutes: remaining / 60000 });
    } else {
      endSession();
    }
  }
});

// Start a focus session
function startSession(durationMinutes, domains) {
  sessionActive = true;
  whitelistedDomains = domains;
  sessionEndTime = Date.now() + durationMinutes * 60 * 1000;

  chrome.storage.local.set({ sessionActive, whitelistedDomains, sessionEndTime });
  chrome.alarms.create('focusSessionEnd', { delayInMinutes: durationMinutes });

  // Notify user
  chrome.notifications.create('focusStart', {
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: '🔒 FocusLock Active',
    message: `Session started. Stay locked in for ${durationMinutes} minutes.`
  });
}

// End the focus session
function endSession() {
  sessionActive = false;
  whitelistedDomains = [];
  sessionEndTime = null;

  chrome.storage.local.set({ sessionActive, whitelistedDomains, sessionEndTime });
  chrome.alarms.clear('focusSessionEnd');

  chrome.notifications.create('focusEnd', {
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: '✅ Session Complete!',
    message: 'Focus session ended. Great work — you stayed locked in!'
  });
}

// Alarm fires when session time is up
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'focusSessionEnd') {
    endSession();
  }
});

// Check if a URL is allowed during the session
function isDomainAllowed(url) {
  if (!sessionActive) return true;

  try {
    const hostname = new URL(url).hostname.replace('www.', '');

    // Always allow chrome internal pages and the blocked page itself
    if (url.startsWith('chrome://') || url.startsWith('chrome-extension://')) return true;

    // Check against whitelist
    return whitelistedDomains.some(domain => {
      const cleanDomain = domain.replace('www.', '');
      return hostname === cleanDomain || hostname.endsWith('.' + cleanDomain);
    });
  } catch {
    return true;
  }
}

// Intercept tab navigation
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0) return; // only main frame
  if (!sessionActive) return;

  if (!isDomainAllowed(details.url)) {
    const blockedUrl = encodeURIComponent(details.url);
    const remaining = Math.ceil((sessionEndTime - Date.now()) / 60000);
    chrome.tabs.update(details.tabId, {
      url: chrome.runtime.getURL(`blocked.html?url=${blockedUrl}&remaining=${remaining}`)
    });
  }
});

// Also intercept tab updates (catches typed URLs)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'loading') return;
  if (!sessionActive) return;
  if (!tab.url) return;

  if (!isDomainAllowed(tab.url)) {
    const blockedUrl = encodeURIComponent(tab.url);
    const remaining = Math.ceil((sessionEndTime - Date.now()) / 60000);
    chrome.tabs.update(tabId, {
      url: chrome.runtime.getURL(`blocked.html?url=${blockedUrl}&remaining=${remaining}`)
    });
  }
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'startSession') {
    startSession(message.duration, message.domains);
    sendResponse({ success: true });
  }

  if (message.action === 'endSession') {
    endSession();
    sendResponse({ success: true });
  }

  if (message.action === 'getStatus') {
    sendResponse({
      sessionActive,
      whitelistedDomains,
      sessionEndTime,
      remainingMs: sessionEndTime ? Math.max(0, sessionEndTime - Date.now()) : 0
    });
  }

  return true;
});
