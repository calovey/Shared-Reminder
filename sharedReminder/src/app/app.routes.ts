import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './auth-guard';

// Pages are loaded on demand, so the login page does not download the app (menu, dialogs,
// push) and the app does not download the login pages.
export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: '',
    loadComponent: () => import('./pages/auth-shell/auth-shell').then(m => m.AuthShellComponent),
    // Still signed in (e.g. the installed app opened at "/"): go straight to the app.
    canActivate: [guestGuard],
    children: [
      {
        path: 'login',
        loadComponent: () => import('./pages/login/login').then(m => m.LoginComponent)
      },
      {
        path: 'register',
        loadComponent: () => import('./pages/register/register').then(m => m.RegisterComponent)
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./pages/forgot-password/forgot-password').then(m => m.ForgotPasswordComponent)
      }
    ]
  },
  {
    path: 'app',
    loadComponent: () => import('./layout/main-layout').then(m => m.MainLayout),
    canActivate: [authGuard],
    children: [
      {
        // No code in the URL: the list opens the user's active workspace.
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./pages/reminder-list/reminder-list')
            .then(m => m.ReminderListComponent)
      },
      {
        path: 'reminders/:code',
        loadComponent: () =>
          import('./pages/reminder-list/reminder-list')
            .then(m => m.ReminderListComponent)
      }
    ]
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];
