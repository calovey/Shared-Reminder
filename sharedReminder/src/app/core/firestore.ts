import { inject, InjectionToken, NgZone } from '@angular/core';
import { FirebaseApp } from '@angular/fire/app';
import { Auth } from '@angular/fire/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

/**
 * The Firestore database. Used instead of provideFirestore() in app.config.ts, which
 * would put the large Firestore SDK into the first download of every page. This way it
 * is only downloaded with the pages that use it (not with the login page).
 */
export const FIRESTORE = new InjectionToken<Firestore>('Firestore', {
  providedIn: 'root',
  factory: () => {
    const app = inject(FirebaseApp);
    inject(Auth); // set up first, so Firestore requests carry the signed-in user
    return inject(NgZone).runOutsideAngular(() => getFirestore(app));
  },
});
