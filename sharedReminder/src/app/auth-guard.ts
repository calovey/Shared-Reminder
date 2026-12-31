import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth, authState } from '@angular/fire/auth';
import { map, take } from 'rxjs/operators';

/** Navigation state key set by the logout button (see guestGuard). */
export const LOGGING_OUT = 'loggingOut';

export const authGuard: CanActivateFn = () => {
  // Start downloading the app while the sign-in is being checked, not after it.
  import('./layout/main-layout').catch(() => undefined);
  import('./pages/reminder-list/reminder-list').catch(() => undefined);

  const auth = inject(Auth);
  const router = inject(Router);

  return authState(auth).pipe(
    take(1),
    map(user => {
      if (user) return true;
      router.navigate(['/login']);
      return false;
    })
  );
};

/**
 * Login, register and forgot-password pages: a user who is still signed in goes
 * straight to the app. The installed app starts at "/", which redirects to /login,
 * so without this it showed the login form on every launch.
 */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);

  // Logging out: the header opens /login first (closing the app's Firestore
  // listeners) and signs out after that, so the user is still signed in here.
  if (router.getCurrentNavigation()?.extras.state?.[LOGGING_OUT]) return true;

  return authState(auth).pipe(
    take(1),
    map(user => (user ? router.createUrlTree(['/app']) : true))
  );
};
