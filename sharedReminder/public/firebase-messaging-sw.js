/*
 * Push service worker for reminder notifications.
 *
 * PushService registers this file with its own scope
 * (/firebase-cloud-messaging-push-scope), so it does not clash with
 * Angular's ngsw-worker.js, which controls the app at "/".
 *
 * The server sends FCM data-only messages: { title, body, link, tag }.
 *
 * Pushes are handled here directly instead of with the Firebase SDK: the SDK
 * shows nothing while the app is open, and Safari on iPhone cancels the push
 * subscription when a push does not show a notification. So every push
 * shows a notification, whether the app is open or not.
 */

// A new version takes over right away instead of waiting.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    // Not JSON: still show a notification (required on iPhone).
  }

  const data = payload.data || {};
  // "notification" part: e.g. test messages from the Firebase Console.
  const notification = payload.notification || {};

  const options = {
    body: data.body || notification.body || '',
    icon: '/assets/favicons/icon-192x192.png',
    // Android status bar: white silhouette of the logo.
    badge: '/assets/favicons/notification-badge-96x96.png',
    data: { link: data.link || '/app' },
  };
  if (data.tag) options.tag = data.tag;

  event.waitUntil(
    self.registration.showNotification(data.title || notification.title || 'Shared Reminder', options),
  );
});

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
