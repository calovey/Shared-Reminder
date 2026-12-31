import { ApplicationConfig, provideBrowserGlobalErrorListeners, isDevMode, inject, provideAppInitializer } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';
import { ThemeService } from './core/services/theme-service';
import { environment } from '../environments/environment';
import { provideFirebaseApp, initializeApp, getApp } from '@angular/fire/app';
import {
  provideAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from '@angular/fire/auth';
import { provideFirestore, getFirestore } from '@angular/fire/firestore';
import { provideHttpClient } from '@angular/common/http';
import { TranslocoHttpLoader } from './transloco-loader';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';

const availableLangs = ['en', 'tr', 'es', 'de'];
type AppLang = 'en' | 'tr' | 'es' | 'de';


function initTheme() {
  inject(ThemeService).setTheme((localStorage.getItem('theme') as 'light' | 'dark') || 'dark');
}

function initLanguage() {
  const savedLang = localStorage.getItem('lang') as AppLang | null;
  const lang = savedLang && availableLangs.includes(savedLang) ? savedLang : 'en';

  inject(TranslocoService).setActiveLang(lang);
  localStorage.setItem('lang', lang);
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideFirebaseApp(() => initializeApp(environment.firebase)),
    provideFirestore(() => getFirestore()),
    // Not getAuth(): it also sets up popup/redirect sign-in, which on mobile and Safari loads
    // a Google iframe (and its third-party cookies) on every start. Google/Apple sign-in will
    // need browserPopupRedirectResolver, passed to signInWithPopup() itself.
    provideAuth(() =>
      initializeAuth(getApp(), {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
      })
    ),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    provideAppInitializer(initTheme),
    provideAppInitializer(initLanguage),
    provideHttpClient(),
    provideTransloco({
      config: {
        availableLangs,
        defaultLang: 'en',
        fallbackLang: 'tr',
        failedRetries: 0,
        missingHandler: {
          // true would download the fallback language on every start as well.
          useFallbackTranslation: false,
          allowEmpty: true,
          logMissingKey: !isDevMode(),
        },
        reRenderOnLangChange: true, prodMode: !isDevMode(),
      },
      loader: TranslocoHttpLoader
    }),
  ],
};
