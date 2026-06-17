# 🔒 FocusLock

**Lock yourself into a focus session. No new tabs. No new apps. No excuses.**

FocusLock is a two-part tool:
- **Browser Extension** — blocks new tabs/sites not on your whitelist
- **Desktop Companion (Python)** — blocks new app launches on Linux Mint

---

## 📁 File Structure

```
focuslock/
├── manifest.json          # Extension config
├── popup.html             # Extension popup UI
├── popup.js               # Popup logic
├── background.js          # Session engine + tab blocking
├── blocked.html           # Page shown when a site is blocked
├── focuslock_desktop.py   # Python script for desktop app blocking
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

---

## 🔧 Installing the Browser Extension

### Chrome / Brave / Edge
1. Open your browser and go to: `chrome://extensions`
2. Toggle **Developer Mode** ON (top-right corner)
3. Click **"Load unpacked"**
4. Select the `focuslock/` folder
5. The FocusLock icon will appear in your toolbar — pin it

### Firefox
1. Go to: `about:debugging#/runtime/this-firefox`
2. Click **"Load Temporary Add-on"**
3. Select the `manifest.json` file inside `focuslock/`

> **Note:** Firefox uses Manifest V2, so you may need to adjust `manifest.json`.  
> Change `"manifest_version": 3` to `2` and move `host_permissions` inside `permissions`.

---

## 🚀 Using the Extension

1. Click the 🔒 FocusLock icon in your browser toolbar
2. **Select a duration** — 15, 25, 45, 60 mins or type a custom time
3. **Check the tabs** you want to allow (all current tabs are pre-checked)
4. Click **"Start Focus Session"**
5. Any attempt to visit a new site → you'll see the blocked page instead
6. Session ends automatically when time is up

---

## 🐍 Installing the Desktop Companion (Linux Mint)

### 1. Install dependency
```bash
pip install psutil --break-system-packages
```

### 2. Run a focus session
```bash
# Block all new apps for 45 minutes
python3 focuslock_desktop.py --duration 45

# Allow extra apps like Spotify during the session
python3 focuslock_desktop.py --duration 25 --allow "spotify,slack"

# See all currently running processes (to decide what to allow)
python3 focuslock_desktop.py --list-running
```

### 3. Run both together (recommended)
Open two terminals:
```bash
# Terminal 1 — start desktop companion
python3 focuslock_desktop.py --duration 45

# Terminal 2 — do your work (IntelliJ, VSCode, etc.)
```

---

## ⚙️ How It Works

### Browser Extension
- On session start, it snapshots the domains of your allowed tabs
- Uses `chrome.webNavigation` + `chrome.tabs.onUpdated` to intercept every navigation
- Non-whitelisted URLs are redirected to `blocked.html` before they load
- A service worker keeps the session alive even when the popup is closed
- Session state persists in `chrome.storage.local` — survives browser restarts

### Desktop Companion
- Takes a snapshot of all running PIDs at session start
- Every 1.5 seconds, checks for new PIDs
- New processes NOT on the allowed list are terminated immediately
- Sends desktop notifications when an app is blocked
- Always allows your terminal, browser, Java, IntelliJ, Git, and system processes

---

## 🛡️ What Gets Blocked

| Scenario | Browser Extension | Desktop Companion |
|---|---|---|
| Opening a new tab to Instagram | ✅ Blocked | — |
| Typing twitter.com in address bar | ✅ Blocked | — |
| Opening WhatsApp desktop app | — | ✅ Blocked |
| Opening a game/random app | — | ✅ Blocked |
| Your allowed tabs (e.g. IntelliJ docs) | ✅ Allowed | — |
| IntelliJ IDEA, Terminal, Chrome | — | ✅ Always allowed |

---

## 💡 Tips

- **Start the desktop companion before the browser extension** so you don't accidentally block IntelliJ or your terminal
- Use `--list-running` first to see what processes are currently active — add anything important to `--allow`
- The 25-minute default maps to a **Pomodoro session** — perfect for focused coding
- You can run multiple back-to-back sessions without reloading the extension

---

## 🔧 Customizing the Default Allowed Apps

Edit `focuslock_desktop.py` and add entries to the `DEFAULT_ALLOWED` set at the top of the file:

```python
DEFAULT_ALLOWED = {
    "bash", "java", "code",
    "spotify",   # ← add whatever you always want allowed
    ...
}
```

---

Built for focused developers. No cloud. No accounts. No nonsense.
# focus-lock
