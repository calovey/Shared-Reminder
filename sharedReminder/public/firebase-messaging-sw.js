/*
 * Firebase Cloud Messaging service worker.
 * Shows reminder notifications while the app is closed or in the background.
 *
 * PushService registers this file with its own scope
 * (/firebase-cloud-messaging-push-scope), so it does not clash with
 * Angular's ngsw-worker.js, which controls the app at "/".
 *
 * The server sends data-only messages: { title, body, link, tag }.
 */

// Our click handler goes first, before the Firebase scripts add their own.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const link = (event.notification.data && event.notification.data.link) || '/app';
  const url = new URL(link, self.location.origin).href;

  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const appWindow = windows.find((w) => new URL(w.url).origin === self.location.origin);

    if (appWindow) {
      // The app is open: bring it to front and let its router open the list.
      await appWindow.focus();
      appWindow.postMessage({ type: 'open-link', link });
      return;
    }

    await clients.openWindow(url);
  })());
});

importScripts('/firebase/firebase-app-compat.js', '/firebase/firebase-messaging-compat.js');

// Public web config (same values as src/environments/environment.ts).
firebase.initializeApp({
  apiKey: 'AIzaSyCWqKBcqf3fdl8ROzG8SWevRdwL63VLZXM',
  authDomain: 'shared-reminder-2e141.firebaseapp.com',
  projectId: 'shared-reminder-2e141',
  storageBucket: 'shared-reminder-2e141.firebasestorage.app',
  messagingSenderId: '211919831139',
  appId: '1:211919831139:web:201a69dad86515c06ff856',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  // Messages with a "notification" part (e.g. test messages from the Firebase
  // Console) are already shown by the Firebase SDK: do not show them twice.
  if (payload.notification) return;

  const data = payload.data || {};

  return self.registration.showNotification(data.title || 'Shared Reminder', {
    body: data.body || '',
    icon: '/assets/icons/icon-192x192.png',
    badge: '/assets/icons/icon-96x96.png',
    // One notification per reminder: a repeat replaces the old one.
    tag: data.tag || undefined,
    data: { link: data.link || '/app' },
  });
});
