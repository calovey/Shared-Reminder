export const environment = {
  baseUrl: 'http://localhost:4200',
    production: false,
    firebase: {
        apiKey: "AIzaSyCWqKBcqf3fdl8ROzG8SWevRdwL63VLZXM",
        authDomain: "shared-reminder-2e141.firebaseapp.com",
        projectId: "shared-reminder-2e141",
        storageBucket: "shared-reminder-2e141.firebasestorage.app",
        messagingSenderId: "211919831139",
        appId: "1:211919831139:web:201a69dad86515c06ff856",
        measurementId: "G-02CR1X520C"
    },
    // Public Web Push (VAPID) key from Firebase Console > Cloud Messaging.
    // It is meant to be public; the private half stays with Firebase.
    vapidKey: "BNx1Z4_1L8zCqew53xe6ymc26DYm2zzyiVczAZ3EPt-YJX79YNieIplHr0auW5Ow3Cds1936Hu7KKP6yOj0ryb4"
};