# Shared Reminder PWA

> **A cross-platform (Web, iOS, Android) shared reminder & list application**
> Built with **Angular**, **PWA**,  **Tailwind** and **Firebase**.

This project is a Progressive Web App (PWA) that lets two or more users share **reminder lists** by invite code, with **real-time synchronization** across devices.

---

## ✨ Features

* 📱 **Progressive Web App (PWA)**

  * Installable on iOS and Android home screens
  * App shell cached by the Angular Service Worker
  * Native-like mobile experience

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

* 🔐 **Accounts**

  * Email & password sign-up and sign-in
  * Password reset by email

* 🌍 **Languages & Themes**

  * English, Turkish, German and Spanish
  * Light and dark theme

### 🗺️ Planned

* Date & time based reminders
* Push notifications (Firebase Cloud Messaging)
* Offline editing with automatic sync (Firestore offline persistence)
* Leaving a shared list

---

## 🧱 Tech Stack

* **Frontend:** Angular
* **PWA:** Angular Service Worker
* **Backend / Realtime DB:** Firebase Firestore
* **Authentication:** Firebase Auth (email & password)
* **Translations:** Transloco
* **Styling:** Tailwind CSS (utility-first, mobile-first, Apple-inspired UI)

---

## 🧠 Architecture Overview

* **App Shell Layout**

  * Top bar (theme, language, share, sign out)
  * Sidebar with your lists (a slide-in drawer on mobile)
  * Main content rendered via Angular Router (`/app/reminders/{code}`)

* **Data Model (Firestore)**

  Each list in the sidebar is a **workspace**. Its document ID is its invite code.

  ```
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
                └── createdBy

  users
    └── {uid}
        ├── email
        ├── displayName
        ├── createdAt
        ├── activeWorkspaceCode   list opened last
        └── workspaces            [{ code, name }] — the user's sidebar
  ```

  * A user can read and change only their own `users/{uid}` document.
  * Only members can read or write a workspace's reminders.
  * List names live in each user's `workspaces` entry, not on the workspace,
    so the same list can have a different name for each member.

---

## 🚀 Getting Started

### 1️⃣ Install dependencies

```bash
npm install
```

### 2️⃣ Run the app locally

```bash
ng serve
```

### 3️⃣ Build PWA

```bash
ng build --configuration production
```

---

## 📦 Deployment

* Can be deployed as a **standalone PWA** (Firebase Hosting, Netlify, etc.)
* Can be published to:

  * **Google Play Store** (via Trusted Web Activity)
  * **Apple App Store** (via Capacitor wrapper)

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

This project is for educational and portfolio purposes.
