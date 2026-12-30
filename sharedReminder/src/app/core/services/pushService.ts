import { inject, Injectable, NgZone } from '@angular/core';
import { FirebaseApp } from '@angular/fire/app';
import { Auth } from '@angular/fire/auth';
import { Firestore } from '@angular/fire/firestore';
import { Router } from '@angular/router';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteToken, getMessaging, getToken, isSupported, Messaging, onMessage } from 'firebase/messaging';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NotificationService } from './notificationService';

/**
 * - unsupported: this browser cannot receive web push
 * - ios-install: iPhone/iPad Safari; push works only after "Add to Home Screen"
 * - default:     not enabled on this device yet
 * - working:     asking for permission / registering
 * - enabled:     this device receives reminder notifications
 * - denied:      the user blocked notifications in the browser
 */
export type PushState = 'unsupported' | 'ios-install' | 'default' | 'working' | 'enabled' | 'denied';

/** Separate scope so it does not clash with Angular's ngsw-worker.js at "/". */
const SW_URL = '/firebase-messaging-sw.js';
const SW_SCOPE = '/firebase-cloud-messaging-push-scope';

/** Set when the user turns notifications off in the app (browser permission may stay granted). */
const DISABLED_KEY = 'push-disabled';
/** The token registered from this device, to replace it when it changes. */
const TOKEN_KEY = 'push-token';

/**
 * Web push for reminders.
 * Each device's FCM token is stored in users/{uid}/fcmTokens/{token};
 * the scheduled Cloud Function sends to those tokens when a reminder is due.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
    private readonly app = inject(FirebaseApp);
    private readonly auth = inject(Auth);
    private readonly firestore = inject(Firestore);
    private readonly zone = inject(NgZone);
    private readonly router = inject(Router);
    private readonly notification = inject(NotificationService);

    private readonly stateSubject = new BehaviorSubject<PushState>('unsupported');
    readonly state$ = this.stateSubject.asObservable();

    private supported = false;
    private initialized = false;
    private messaging: Messaging | null = null;
    private registration: ServiceWorkerRegistration | null = null;
    private currentToken: string | null = null;

    /** Call once after sign-in. Re-registers this device if notifications were enabled before. */
    async init() {
        if (this.initialized) return;
        this.initialized = true;

        this.supported = await this.checkSupport();
        if (!this.supported) {
            this.stateSubject.next(this.isIosBrowser() ? 'ios-install' : 'unsupported');
            return;
        }

        this.listenForNotificationClicks();

        if (Notification.permission === 'granted' && localStorage.getItem(DISABLED_KEY) !== '1') {
            try {
                await this.registerDevice();
                return;
            } catch (err) {
                console.error('Push registration failed', err);
            }
        }

        this.updateState();
    }

    /**
     * Asks for permission and registers this device.
     * Must be called straight from a click: Safari only shows the prompt for a user gesture.
     */
    async enable(): Promise<boolean> {
        if (!this.supported) return false;

        this.stateSubject.next('working');
        const permission = await Notification.requestPermission();

        if (permission !== 'granted') {
            this.updateState();
            return false;
        }

        localStorage.removeItem(DISABLED_KEY);

        try {
            await this.registerDevice();
            return true;
        } catch (err) {
            this.updateState();
            throw err;
        }
    }

    /** Stops notifications on this device (the browser permission itself stays as it is). */
    async disable() {
        this.stateSubject.next('working');
        localStorage.setItem(DISABLED_KEY, '1');

        try {
            await this.removeDevice();
        } finally {
            this.updateState();
        }
    }

    /** Call before signing out, while the user can still delete their own token document. */
    async unregisterOnLogout() {
        try {
            await this.removeDevice();
        } catch (err) {
            console.error('Push cleanup on logout failed', err);
        } finally {
            this.initialized = false;
            this.stateSubject.next('unsupported');
        }
    }

    private async registerDevice() {
        const user = await this.requireUser();

        const token = await getToken(this.getMessaging(), {
            vapidKey: environment.vapidKey,
            serviceWorkerRegistration: await this.getRegistration(),
        });

        if (!token) throw new Error('No FCM token returned');

        // The token can change over time: drop the old one so the server stops using it.
        const previous = localStorage.getItem(TOKEN_KEY);
        if (previous && previous !== token) {
            await deleteDoc(this.tokenDoc(user.uid, previous)).catch(() => undefined);
        }

        try {
            await setDoc(this.tokenDoc(user.uid, token), {
                updatedAt: serverTimestamp(),
                userAgent: navigator.userAgent.slice(0, 300),
            });
        } catch (err) {
            // Shows exactly which user/path Firestore rejected, to compare with the rules.
            console.error(`Saving push token failed (project ${environment.firebase.projectId}, ` +
                `path users/${user.uid}/fcmTokens/${token.slice(0, 12)}...)`, err);
            throw err;
        }

        localStorage.setItem(TOKEN_KEY, token);
        this.currentToken = token;
        this.stateSubject.next('enabled');
    }

    private async removeDevice() {
        const token = this.currentToken ?? localStorage.getItem(TOKEN_KEY);
        const uid = this.auth.currentUser?.uid;

        if (token && uid) {
            await deleteDoc(this.tokenDoc(uid, token)).catch((err) => console.error(err));
        }

        if (this.messaging && this.currentToken) {
            await deleteToken(this.messaging).catch((err) => console.error(err));
        }

        localStorage.removeItem(TOKEN_KEY);
        this.currentToken = null;
    }

    /**
     * Registers firebase-messaging-sw.js and waits until it is active:
     * the push subscription fails while the worker is still installing
     * (the first time notifications are turned on).
     */
    private async getRegistration(): Promise<ServiceWorkerRegistration> {
        if (this.registration?.active) return this.registration;

        const registration = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
        await this.waitUntilActive(registration);

        this.registration = registration;
        return registration;
    }

    private waitUntilActive(registration: ServiceWorkerRegistration): Promise<void> {
        if (registration.active) return Promise.resolve();

        const worker = registration.installing ?? registration.waiting;
        if (!worker) return Promise.resolve();

        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('Push service worker did not activate')), 15000);

            worker.addEventListener('statechange', () => {
                if (worker.state === 'activated') {
                    clearTimeout(timer);
                    resolve();
                } else if (worker.state === 'redundant') {
                    clearTimeout(timer);
                    reject(new Error('Push service worker failed to install'));
                }
            });
        });
    }

    private getMessaging(): Messaging {
        if (!this.messaging) {
            this.messaging = getMessaging(this.app);

            // App open and visible: the service worker does not show a system
            // notification, so show the reminder as an in-app toast instead.
            onMessage(this.messaging, (payload) => {
                const data = payload.data ?? {};
                const title = data['title'] ?? payload.notification?.title;
                const body = data['body'] ?? payload.notification?.body ?? '';
                this.zone.run(() => this.notification.showInfo(body, title));
            });
        }

        return this.messaging;
    }

    /** firebase-messaging-sw.js posts { type: 'open-link' } when a notification is clicked. */
    private listenForNotificationClicks() {
        navigator.serviceWorker.addEventListener('message', (event) => {
            const data = event.data;
            if (data?.type === 'open-link' && typeof data.link === 'string' && data.link.startsWith('/')) {
                this.zone.run(() => this.router.navigateByUrl(data.link));
            }
        });
    }

    private updateState() {
        if (!this.supported) {
            this.stateSubject.next(this.isIosBrowser() ? 'ios-install' : 'unsupported');
        } else if (Notification.permission === 'denied') {
            this.stateSubject.next('denied');
        } else if (this.currentToken) {
            this.stateSubject.next('enabled');
        } else {
            this.stateSubject.next('default');
        }
    }

    private async checkSupport(): Promise<boolean> {
        if (!('Notification' in window) || !('serviceWorker' in navigator)) return false;

        try {
            return await isSupported();
        } catch {
            return false;
        }
    }

    /** iPhone/iPad not opened from the home screen (web push needs the installed app there). */
    private isIosBrowser(): boolean {
        const ua = navigator.userAgent;
        const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const standalone = window.matchMedia('(display-mode: standalone)').matches
            || (navigator as Navigator & { standalone?: boolean }).standalone === true;

        return isIos && !standalone;
    }

    private tokenDoc(uid: string, token: string) {
        return doc(this.firestore, `users/${uid}/fcmTokens/${token}`);
    }

    private async requireUser() {
        await this.auth.authStateReady();

        const user = this.auth.currentUser;
        if (!user) throw new Error('User not authenticated');

        return user;
    }
}
