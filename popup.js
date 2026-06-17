// FocusLock - Popup Script

let selectedDuration = 25;
let checkedTabs = new Set();
let allTabs = [];
let sessionDurationMs = 0;
let timerInterval = null;

// ---- INIT ----
document.addEventListener('DOMContentLoaded', async () => {
  await checkSessionStatus();
  await loadOpenTabs();
  setupDurationButtons();
  setupEventListeners();
});

// ---- CHECK IF SESSION IS ACTIVE ----
async function checkSessionStatus() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'getStatus' }, (res) => {
      if (res && res.sessionActive) {
        sessionDurationMs = res.sessionEndTime - (res.sessionEndTime - res.remainingMs - (Date.now() - res.sessionEndTime + res.remainingMs));
        showActiveView(res);
      }
      resolve();
    });
  });
}

// ---- LOAD OPEN TABS ----
async function loadOpenTabs() {
  allTabs = await chrome.tabs.query({ currentWindow: true });
  const list = document.getElementById('tabsList');
  list.innerHTML = '';

  if (allTabs.length === 0) {
    list.innerHTML = '<div class="empty-msg">No tabs found.</div>';
    return;
  }

  allTabs.forEach(tab => {
    const domain = getDomain(tab.url);
    if (!domain) return;

    // Auto-check current tab
    checkedTabs.add(tab.id);

    const item = document.createElement('div');
    item.className = 'tab-item checked';
    item.dataset.tabId = tab.id;
    item.dataset.domain = domain;

    item.innerHTML = `
      <div class="tab-check"></div>
      <img class="tab-favicon" src="${tab.favIconUrl || ''}" onerror="this.style.display='none'" />
      <span class="tab-domain">${domain}</span>
    `;

    item.addEventListener('click', () => toggleTab(item, tab.id));
    list.appendChild(item);
  });
}

function toggleTab(item, tabId) {
  if (checkedTabs.has(tabId)) {
    checkedTabs.delete(tabId);
    item.classList.remove('checked');
  } else {
    checkedTabs.add(tabId);
    item.classList.add('checked');
  }
}

// ---- DURATION BUTTONS ----
function setupDurationButtons() {
  document.querySelectorAll('.duration-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.duration-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedDuration = parseInt(btn.dataset.val);
      document.getElementById('customDuration').value = '';
    });
  });

  document.getElementById('customDuration').addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    if (val > 0) {
      selectedDuration = val;
      document.querySelectorAll('.duration-btn').forEach(b => b.classList.remove('selected'));
    }
  });
}

// ---- EVENT LISTENERS ----
function setupEventListeners() {
  document.getElementById('startBtn').addEventListener('click', startSession);
  document.getElementById('endBtn').addEventListener('click', endSession);

  document.getElementById('selectAllBtn').addEventListener('click', () => {
    const allChecked = checkedTabs.size === allTabs.length;
    checkedTabs.clear();

    document.querySelectorAll('.tab-item').forEach(item => {
      if (!allChecked) {
        const tabId = parseInt(item.dataset.tabId);
        checkedTabs.add(tabId);
        item.classList.add('checked');
      } else {
        item.classList.remove('checked');
      }
    });
  });
}

// ---- START SESSION ----
function startSession() {
  if (checkedTabs.size === 0) {
    alert('Please select at least one allowed tab.');
    return;
  }

  // Collect unique domains from checked tabs
  const domains = [];
  document.querySelectorAll('.tab-item.checked').forEach(item => {
    const domain = item.dataset.domain;
    if (domain && !domains.includes(domain)) {
      domains.push(domain);
    }
  });

  // Always allow chrome:// and extension pages
  domains.push('newtab');

  chrome.runtime.sendMessage({
    action: 'startSession',
    duration: selectedDuration,
    domains: domains
  }, (res) => {
    if (res && res.success) {
      chrome.runtime.sendMessage({ action: 'getStatus' }, (status) => {
        showActiveView(status);
      });
    }
  });
}

// ---- END SESSION ----
function endSession() {
  if (!confirm('End session early? Your focus streak will be broken.')) return;

  chrome.runtime.sendMessage({ action: 'endSession' }, () => {
    clearInterval(timerInterval);
    showIdleView();
  });
}

// ---- SHOW ACTIVE VIEW ----
function showActiveView(status) {
  document.getElementById('idle-view').style.display = 'none';
  document.getElementById('active-view').style.display = 'block';

  // Status bar
  document.getElementById('statusDot').classList.add('active');
  document.getElementById('statusLabel').textContent = 'ACTIVE';
  document.getElementById('statusLabel').classList.add('active');
  document.getElementById('headerTimer').style.display = 'block';

  // Whitelist tags
  const tagsContainer = document.getElementById('whitelistTags');
  tagsContainer.innerHTML = '';
  (status.whitelistedDomains || []).forEach(domain => {
    if (domain === 'newtab') return;
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = domain;
    tagsContainer.appendChild(tag);
  });

  // Start timer
  const totalMs = status.sessionEndTime - Date.now() + status.remainingMs;
  startCountdown(status.remainingMs, status.remainingMs);
}

// ---- SHOW IDLE VIEW ----
function showIdleView() {
  document.getElementById('idle-view').style.display = 'block';
  document.getElementById('active-view').style.display = 'none';

  document.getElementById('statusDot').classList.remove('active');
  document.getElementById('statusLabel').textContent = 'IDLE';
  document.getElementById('statusLabel').classList.remove('active');
  document.getElementById('headerTimer').style.display = 'none';

  loadOpenTabs();
}

// ---- COUNTDOWN TIMER ----
function startCountdown(remainingMs, totalMs) {
  clearInterval(timerInterval);

  function update() {
    chrome.runtime.sendMessage({ action: 'getStatus' }, (res) => {
      if (!res || !res.sessionActive) {
        clearInterval(timerInterval);
        showIdleView();
        return;
      }

      const ms = res.remainingMs;
      const mins = Math.floor(ms / 60000);
      const secs = Math.floor((ms % 60000) / 1000);
      const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

      document.getElementById('bigTimer').textContent = formatted;
      document.getElementById('headerTimer').textContent = formatted;

      // Progress bar
      const progress = (ms / totalMs) * 100;
      document.getElementById('progressFill').style.width = `${Math.max(0, progress)}%`;
    });
  }

  update();
  timerInterval = setInterval(update, 1000);
}

// ---- HELPERS ----
function getDomain(url) {
  try {
    if (!url || url.startsWith('chrome://') || url.startsWith('chrome-extension://')) return null;
    return new URL(url).hostname.replace('www.', '');
  } catch {
    return null;
  }
}
