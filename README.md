# CarePulse — Local Medicine & Diabetes Tracker

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-0F766E.svg)](./LICENSE)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-support-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/mauriciosarr)

**CarePulse** is a privacy-first, 100% local, Android-installable (PWA) medication and diabetes tracker. All schedules, refill dates, dose activity logs, blood sugar readings, and insulin doses stay directly on your device using browser `localStorage`—with built-in validated **JSON backup, export, and import** so you always own your health data.

---

## Screenshots

### Today Schedule & Daily Reminders (Desktop & Android Mobile)

<table>
  <tr>
    <td width="72%">
      <img src="./docs/screenshots/today-desktop.png" alt="CarePulse Today view showing 7-day date strip, active daily reminders, grouped schedule, adherence ring, refill watch, and diabetes snapshot" />
    </td>
    <td width="28%">
      <img src="./docs/screenshots/mobile-android.png" alt="CarePulse Android mobile view with compact top bar, actionable reminder card, morning doses, and Material 3 bottom navigation bar" />
    </td>
  </tr>
</table>

### Medications & Refill Countdowns

![Medications and Refills screen showing active prescriptions, supply progress bars, refill dates, and reminder switches](./docs/screenshots/medications-refills.png)

### Daily Activity Log (Taken, Missed & Skipped Doses)

![Daily Activity Log screen showing 7-day completion rate bars, status filters, and chronological dose history](./docs/screenshots/activity-log.png)

### Diabetes Log (Blood Sugar Trend & Insulin Doses)

![Diabetes Log screen showing blood sugar trend chart with shaded target range, mg/dL and mmol/L switcher, and insulin logs](./docs/screenshots/diabetes-log.png)

### Local JSON Backup, Export & Import

![Backup and Settings dialog showing local record summary, JSON export, clipboard copy, and validated file or pasted JSON import](./docs/screenshots/json-backup.png)

---

## Features

- **Daily Medication Reminders**: Schedule multiple daily times per medication with actionable **Take Now** and **Snooze 15m** cards, optional browser/Android notifications, configurable lead time, and a built-in **Test Daily Reminder** trigger.
- **Supply & Refill Date Tracking**: Automatically decrements remaining supply when doses are taken (and restores supply on undo), calculates estimated refill dates from daily usage, highlights low-supply prescriptions, and logs refill history.
- **Daily Activity Log**: Review chronological **Taken**, **Missed**, and **Skipped** doses across 7-, 14-, or 30-day windows with a 7-day completion bar chart and one-tap retroactive corrections.
- **Diabetes Log**: Track blood sugar levels (switch seamlessly between `mg/dL` and `mmol/L`), meal timing (`Fasting`, `Before Meal`, `After Meal`, `Bedtime`), insulin doses (`Rapid/Bolus`, `Long-Acting/Basal`, `Premixed`), carbs, and notes alongside a trend chart with customizable target range shading.
- **100% Local Storage + JSON Backup/Restore**: No accounts, cloud databases, or external trackers. Export a versioned `.json` backup file (or copy JSON directly), validate incoming backups before restoring, and choose **Merge with Existing** or **Replace All Data**.
- **Android-Ready PWA**: Responsive Material 3–inspired interface with a 4-tab thumb navigation bar, 44px+ touch targets, web app manifest, maskable Android icons, and offline service worker caching.

---

## Install on Android

1. Open CarePulse in **Chrome on Android**.
2. Tap **Install App** (or open Chrome's **⋮** menu and select **Install app** / **Add to Home screen**).
3. Open **Backup & Settings → Reminders & Targets** to enable device notifications for daily medication reminders.

---

## Running Locally

### Prerequisites

- Node.js 20+ and npm

### Install & Start

```bash
npm install
npm run dev
```

The app runs at `http://localhost:3000`.

### Build & Verify

```bash
# Type-check
npm run lint

# Run pure logic unit tests (refills, schedules, diabetes math, JSON backup)
npx tsx --test src/utils/core.test.ts

# Production build
npm run build
```

---

## JSON Backup Format

Backups exported from **Backup & Settings** follow a versioned JSON schema (`schemaVersion: 1`):

```json
{
  "app": "CarePulse",
  "schemaVersion": 1,
  "exportedAt": "2026-12-26T18:00:00.000Z",
  "counts": {
    "medications": 5,
    "doseLogs": 26,
    "refillHistory": 2,
    "diabetesLogs": 10
  },
  "data": {
    "medications": [],
    "doseLogs": [],
    "refillHistory": [],
    "diabetesLogs": [],
    "settings": {}
  }
}
```

---

## Project Structure

```text
├── docs/screenshots/      # README screenshots (desktop & mobile)
├── public/                # PWA icons (SVG, PNG, maskable Android icon)
├── src/
│   ├── components/        # Today, Medications, Activity, Diabetes, Backup & modals
│   ├── data/              # Deterministic initial sample schedule
│   ├── hooks/             # PWA install & offline status hooks
│   ├── utils/             # Pure medication, refill, diabetes, backup & test modules
│   ├── App.tsx            # Responsive Android/Desktop application shell
│   └── types.ts           # Core TypeScript domain models
├── LICENSE                # GNU General Public License v3.0
└── vite.config.ts         # Vite + Tailwind CSS + vite-plugin-pwa configuration
```

---

## License

CarePulse is free and open-source software licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See the [LICENSE](./LICENSE) file for full details.
