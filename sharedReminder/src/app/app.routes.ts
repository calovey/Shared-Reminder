import { Routes } from '@angular/router';
import { MainLayout } from './layout/main-layout';
import { AuthShellComponent } from './pages/auth-shell/auth-shell';
import { LoginComponent } from './pages/login/login';
import { RegisterComponent } from './pages/register/register';
import { ForgotPasswordComponent } from './pages/forgot-password/forgot-password';
import { authGuard, guestGuard } from './auth.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: '',
    component: AuthShellComponent,
    // Still signed in (e.g. the installed app opened at "/"): go straight to the app.
    canActivate: [guestGuard],
    children: [
      {
        path: 'login',
        component: LoginComponent
      },
      {
        path: 'register',
        component: RegisterComponent
      },
      {
        path: 'forgot-password',
        component: ForgotPasswordComponent
      }
    ]
  },
  {
    path: 'app',
    component: MainLayout,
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
