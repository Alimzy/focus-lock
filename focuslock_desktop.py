#!/usr/bin/env python3
"""
FocusLock Desktop Companion
============================
Blocks new desktop app launches during a focus session on Linux Mint.
Works alongside the FocusLock browser extension.

Usage:
    python3 focuslock_desktop.py --duration 45
    python3 focuslock_desktop.py --duration 25 --allow "code,terminal,nautilus"

Requirements:
    pip install psutil --break-system-packages
"""

import psutil
import time
import argparse
import subprocess
import signal
import sys
import os
from datetime import datetime, timedelta

# ── ANSI colors ──────────────────────────────────────────────────────────────
YELLOW  = "\033[93m"
RED     = "\033[91m"
GREEN   = "\033[92m"
CYAN    = "\033[96m"
MUTED   = "\033[90m"
BOLD    = "\033[1m"
RESET   = "\033[0m"

# ── Default allowed apps (always safe to keep open) ──────────────────────────
DEFAULT_ALLOWED = {
    # Terminals
    "bash", "zsh", "fish", "sh", "terminal", "gnome-terminal",
    "xterm", "konsole", "tilix", "terminator", "alacritty",
    # Browsers (managed by extension)
    "chrome", "chromium", "firefox", "brave", "opera",
    # Dev tools
    "java", "idea", "code", "python3", "python", "node", "npm",
    "mvn", "gradle", "git", "ssh",
    # System essentials
    "systemd", "dbus", "pulseaudio", "pipewire", "Xorg", "xdg",
    "nautilus", "cinnamon", "muffin", "nemo",
    "dconf", "gvfs", "at-spi", "ibus",
}

def banner():
    print(f"""
{YELLOW}{BOLD}╔════════════════════════════════════╗
║        FOCUSLOCK DESKTOP           ║
║   No new apps. No distractions.    ║
╚════════════════════════════════════╝{RESET}
""")

def notify(title, message):
    """Send a desktop notification."""
    try:
        subprocess.Popen(
            ["notify-send", "-i", "dialog-warning", title, message],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
    except FileNotFoundError:
        pass  # notify-send not installed, skip

def format_time(seconds):
    m, s = divmod(int(seconds), 60)
    return f"{m:02d}:{s:02d}"

def get_running_pids():
    """Return a dict of {pid: process_name} for all running processes."""
    procs = {}
    for proc in psutil.process_iter(['pid', 'name', 'exe']):
        try:
            procs[proc.pid] = proc.info['name'] or ''
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            pass
    return procs

def is_allowed(proc_name, allowed_set):
    """Check if a process name is in the allowed set."""
    name_lower = proc_name.lower()
    return any(allowed.lower() in name_lower for allowed in allowed_set)

def kill_process(pid, proc_name):
    """Attempt to terminate a new process."""
    try:
        proc = psutil.Process(pid)
        proc.terminate()
        time.sleep(0.3)
        if proc.is_running():
            proc.kill()
        print(f"  {RED}✕ Blocked:{RESET} {proc_name} (PID {pid})")
        notify(
            "FocusLock — App Blocked",
            f"'{proc_name}' was blocked during your focus session."
        )
        return True
    except (psutil.NoSuchProcess, psutil.AccessDenied):
        return False

def run_session(duration_minutes, allowed_set):
    banner()

    end_time = datetime.now() + timedelta(minutes=duration_minutes)
    print(f"{CYAN}Session started.{RESET} Duration: {BOLD}{duration_minutes} minutes{RESET}")
    print(f"Ends at: {end_time.strftime('%H:%M:%S')}")
    print(f"\n{MUTED}Allowed apps: {', '.join(sorted(allowed_set))}{RESET}")
    print(f"\n{YELLOW}Monitoring for new app launches... (Ctrl+C to cancel){RESET}\n")

    notify("🔒 FocusLock Active", f"Desktop locked for {duration_minutes} minutes. Stay focused!")

    # Snapshot of processes at session start
    known_pids = get_running_pids()
    blocked_count = 0
    last_display = time.time()

    try:
        while datetime.now() < end_time:
            time.sleep(1.5)

            # Refresh running processes
            current_pids = get_running_pids()
            new_pids = set(current_pids.keys()) - set(known_pids.keys())

            for pid in new_pids:
                proc_name = current_pids.get(pid, '')
                if not proc_name:
                    continue

                if is_allowed(proc_name, allowed_set):
                    known_pids[pid] = proc_name
                    print(f"  {GREEN}✓ Allowed:{RESET} {proc_name} (PID {pid})")
                else:
                    if kill_process(pid, proc_name):
                        blocked_count += 1
                    else:
                        known_pids[pid] = proc_name

            # Update known pids (remove dead ones)
            known_pids = {pid: name for pid, name in current_pids.items()}

            # Print remaining time every 30 seconds
            now = time.time()
            if now - last_display >= 30:
                remaining = (end_time - datetime.now()).total_seconds()
                print(f"\n{MUTED}⏱  {format_time(remaining)} remaining | {blocked_count} apps blocked so far{RESET}\n")
                last_display = now

    except KeyboardInterrupt:
        print(f"\n\n{YELLOW}Session cancelled early.{RESET}")
        notify("FocusLock Ended Early", "Session was cancelled before time was up.")
        sys.exit(0)

    # Session complete
    print(f"\n{GREEN}{BOLD}✅ Focus session complete!{RESET}")
    print(f"   Duration: {duration_minutes} minutes")
    print(f"   Apps blocked: {blocked_count}")
    notify("✅ FocusLock — Session Complete!", f"Great work! You stayed locked in for {duration_minutes} minutes.")

def main():
    parser = argparse.ArgumentParser(
        description="FocusLock Desktop — Block new app launches during a focus session."
    )
    parser.add_argument(
        "--duration", "-d",
        type=int,
        required=True,
        help="Session duration in minutes (e.g. --duration 45)"
    )
    parser.add_argument(
        "--allow", "-a",
        type=str,
        default="",
        help="Comma-separated extra apps to allow (e.g. --allow 'spotify,slack')"
    )
    parser.add_argument(
        "--list-running",
        action="store_true",
        help="List all currently running processes and exit"
    )

    args = parser.parse_args()

    if args.list_running:
        print(f"\n{CYAN}Currently running processes:{RESET}\n")
        procs = get_running_pids()
        seen = set()
        for pid, name in sorted(procs.items(), key=lambda x: x[1].lower()):
            if name and name not in seen:
                print(f"  {MUTED}{name}{RESET}")
                seen.add(name)
        sys.exit(0)

    if args.duration <= 0 or args.duration > 480:
        print(f"{RED}Duration must be between 1 and 480 minutes.{RESET}")
        sys.exit(1)

    # Build allowed set
    allowed_set = DEFAULT_ALLOWED.copy()
    if args.allow:
        extras = [a.strip() for a in args.allow.split(",") if a.strip()]
        allowed_set.update(extras)
        print(f"\n{CYAN}Extra allowed apps:{RESET} {', '.join(extras)}")

    run_session(args.duration, allowed_set)

if __name__ == "__main__":
    main()
