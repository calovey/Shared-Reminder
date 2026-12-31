# Shared Reminder PWA

> **A cross-platform (Web, iOS, Android) shared reminder & list application**
> Built with **Angular**, **PWA**, **Tailwind** and **Firebase**.

This project is a Progressive Web App (PWA) that lets two or more users share **reminder lists** by invite code, with **real-time synchronization** and **push notifications** across devices.

---

## ✨ Features

* 📱 **Progressive Web App (PWA)**

  * Installable on iOS and Android home screens
  * App shell cached by the Angular Service Worker
  * Updates itself on the next launch after a new release
  * The current version is shown at the bottom of the sidebar

* 👥 **Shared Lists (Invite by Code)**

  * Every list gets an auto-generated 6-character code (letters and digits, e.g. `K7QM2P`)
  * Join someone's list by entering its code, or by opening its link (`/app/reminders/{code}`)
  * Joined lists stay in your sidebar

* 📋 **Multiple Lists**

  * Create as many lists as you like, each with its own code
  * Give a list a name, rename it, or remove it from your sidebar
  * Names are personal: each member can name the same list differently

* 🔄 **Real-time Synchronization**

  * Instant updates across all connected devices
  * No manual refresh required

* ✅ **Reminders**

  * Add, complete and delete reminders
  * Optional date & time: set it when adding a reminder or later, change or clear it
  * Times are shown as "Today 14:30" / "Tomorrow 09:00"; overdue reminders are highlighted

* 🔔 **Push Notifications**

  * Turn notifications on or off per device from the sidebar
  * When a reminder's time comes, every member who has the list in their sidebar gets a notification
  * The title is the list name as each member named it; tapping it opens the list
  * Works in desktop browsers and on Android; on iPhone/iPad after adding the app to the Home Screen (iOS 16.4+)

* 🔐 **Accounts**

  * Email & password sign-up and sign-in
  * Password reset by email
  * "Remember me": stay signed in on this device until you sign out; otherwise the session ends when the tab or the installed app is closed

* 🌍 **Languages & Themes**

  * English, Turkish, German and Spanish
  * Light and dark theme

### 🗺️ Planned

* Sign in with Google
* Offline editing with automatic sync (Firestore offline persistence)
* Leaving a shared list

---

## 🧱 Tech Stack

* **Frontend:** Angular 20 (standalone components)
* **PWA:** Angular Service Worker
* **Backend / Realtime DB:** Firebase Firestore
* **Authentication:** Firebase Auth (email & password)
* **Push notifications:** Firebase Cloud Messaging (web push)
* **Scheduled jobs:** Firebase Cloud Functions (2nd gen, Node.js 22)
* **Translations:** Transloco
* **Styling:** Tailwind CSS (utility-first, mobile-first, Apple-inspired UI)
* **Hosting:** Netlify

---

## 📁 Project Structure

```text
Shared-Reminder/
├── sharedReminder/                    Angular app (deployed to Netlify)
│   ├── src/app/                       pages, layout, services
│   ├── public/i18n/                   translations (tr, en, de, es)
│   └── public/firebase-messaging-sw.js   service worker that shows push notifications
├── functions/                         Cloud Function that sends reminder notifications
├── firebase.json                      Firebase CLI config (functions only)
└── netlify.toml                       Netlify build settings
```

---

## 🧠 Architecture Overview

* **App Shell Layout**

  * Top bar (theme, language, share, sign out)
  * Sidebar with your lists, notification switch and "Join with Code" (a slide-in drawer on mobile)
  * Main content rendered via Angular Router (`/app/reminders/{code}`)

* **Data Model (Firestore)**

  Each list in the sidebar is a **workspace**. Its document ID is its invite code.

  ```text
  workspaces
    └── {code}                  e.g. "K7QM2P"
        ├── createdAt
        ├── createdBy           uid of the creator
        ├── members             array of uids
        └── reminders
            └── {reminderId}
                ├── text
                ├── completed
                ├── createdAt
                ├── createdBy
                ├── remindAt    optional: when to notify
                └── notified    false until the notification is sent

  users
    └── {uid}
        ├── email
        ├── displayName
        ├── createdAt
        ├── activeWorkspaceCode   list opened last
        ├── workspaces            [{ code, name }]: the user's sidebar
        └── fcmTokens
            └── {token}           one per device with notifications on
                ├── updatedAt
                └── userAgent
  ```

  * A user can read and change only their own `users/{uid}` document and its `fcmTokens`.
  * Only members can read or write a workspace's reminders.
  * List names live in each user's `workspaces` entry, not on the workspace,
    so the same list can have a different name for each member.
  * Security rules are managed in the Firebase Console; they are not stored in this repository.

* **Push Notifications**

  1. When a device turns notifications on, its FCM token is saved in `users/{uid}/fcmTokens/{token}`.
  2. The Cloud Function `sendDueReminders` runs every minute and finds reminders with
     `notified == false` and `remindAt <= now`.
  3. It marks each reminder as `notified: true`, then sends a data-only message to the
     tokens of every member who still has the list in their sidebar. Completed reminders
     are skipped, and tokens that no longer work are deleted.
  4. `firebase-messaging-sw.js` shows the notification, also while the app is open
     (Safari on iPhone requires a visible notification for every push). Tapping it opens the list.

  Changing a reminder's time sets `notified` back to `false`, so it is sent again at the new time.

---

## 🚀 Getting Started

All app commands run in the `sharedReminder` folder.

### 1️⃣ Install dependencies

```bash
cd sharedReminder
npm install
```

### 2️⃣ Run the app locally

```bash
npm start
```

The service worker is active only in production builds; push notifications also work on `localhost`.

### 3️⃣ Build PWA

```bash
npm run build
```

### 🔥 Firebase setup (for your own project)

1. Create a Firebase project and enable **Authentication → Email/Password** and **Firestore**.
2. Put the web app config in `sharedReminder/src/environments/environment.ts` and
   `environment.development.ts`, plus the Web Push key (`vapidKey`) from
   **Project settings → Cloud Messaging → Web Push certificates**.
3. Publish security rules in the Firebase Console that match the data model above.
4. Create a Firestore composite index: collection group `reminders`,
   fields `notified` (ascending) and `remindAt` (ascending).
5. Cloud Functions need the **Blaze** (pay-as-you-go) plan; for a few users the usage stays
   within the free quotas.

---

## 📦 Deployment

### Web app (Netlify)

Netlify builds the app on every push (`netlify.toml`): base folder `sharedReminder`,
command `npm run build`, publish folder `dist/sharedReminder/browser`, with an SPA redirect to `index.html`.

### Notification function (Firebase)

The function runs on Firebase, not on Netlify, so **a git push does not update it**.
Deploy it from the repository root whenever `functions/` changes:

```bash
npm install --prefix functions   # first time only
npm install -g firebase-tools    # first time only
firebase login                   # first time only
firebase deploy --only functions
```

Logs: `firebase functions:log`

### Releasing a new version

1. Bump the version in the `sharedReminder` folder (shown at the bottom of the sidebar):

   ```bash
   npm version patch --no-git-tag-version   # or minor / major
   ```

2. Commit and push. Installed apps pick up the new version the next time they are opened.

On iPhone the Home Screen icon and name are copied when the app is added, so icon changes
show up only after removing and adding the app again.

### Store publishing (possible later)

* **Google Play Store** (via Trusted Web Activity)
* **Apple App Store** (via Capacitor wrapper)

---

## 📲 Installing on a Phone

* **iPhone / iPad (iOS 16.4+):** open the site in Safari → **Share** → **Add to Home Screen**.
  Open the app from the new icon, sign in and tap **Turn on notifications** in the menu.
* **Android:** open the site in Chrome → menu → **Install app** (or **Add to Home screen**),
  then turn on notifications from the menu.

---

## 🎯 Project Goals

* Demonstrate a **real-world PWA architecture**
* Showcase **real-time collaboration** features
* Provide a strong **portfolio project** for mobile-first web development
* Avoid native mobile development while still delivering native-like UX

---

## 📌 Notes

* This project intentionally avoids SSR (Server-Side Rendering) because every page sits behind sign-in.
* UI/UX is designed to follow mobile and Apple Human Interface Guidelines.

---

## 👩‍💻 Author

**Damla**
FullStack Developer

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

Icons are from [Font Awesome Free](https://fontawesome.com), licensed under [CC BY 4.0](https://fontawesome.com/license/free).
