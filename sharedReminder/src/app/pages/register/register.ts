import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { Auth, createUserWithEmailAndPassword, updateProfile } from '@angular/fire/auth';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { FIRESTORE } from '../../core/firestore';
import { NotificationService } from '../../core/services/notification-service';
import { Icon } from '../../shared/icon/icon';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslocoModule, Icon],
  templateUrl: './register.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './register.scss',
})
export class RegisterComponent {
  private notification = inject(NotificationService);
  private auth = inject(Auth);
  private firestore = inject(FIRESTORE);
  private transloco = inject(TranslocoService);

  fullName = '';
  email = '';
  password = '';
  confirmPassword = '';
  showPassword = false;
  showConfirmPassword = false;
  loading = false;
  errorMessage = '';

  constructor(private _router: Router) {}

  private t(key: string): string {
    return this.transloco.translate(key);
  }

  async register() {
    if (!this.fullName || !this.email || !this.password || !this.confirmPassword) {
      const message = this.t('auth.register.errors.requiredFields');
      this.errorMessage = message;
      this.notification.showWarning(message, this.t('auth.notifications.missingField'));
      return;
    }

    if (this.password !== this.confirmPassword) {
      const message = this.t('auth.register.errors.passwordMismatch');
      this.errorMessage = message;
      this.notification.showWarning(message, this.t('auth.notifications.invalidInput'));
      return;
    }

    if (this.password.length < 6) {
      const message = this.t('auth.register.errors.weakPassword');
      this.errorMessage = message;
      this.notification.showWarning(message, this.t('auth.notifications.weakPassword'));
      return;
    }

    this.loading = true;
    this.errorMessage = '';

    try {
      const userCredential = await createUserWithEmailAndPassword(this.auth, this.email, this.password);

      await updateProfile(userCredential.user, { displayName: this.fullName });
      await setDoc(
        doc(this.firestore, `users/${userCredential.user.uid}`),
        {
          email: this.email,
          displayName: this.fullName,
          activeWorkspaceCode: null,
          createdAt: serverTimestamp(),
        },
        { merge: true },
      );

      this.notification.showSuccess(this.t('auth.register.success.message'), this.t('auth.register.success.title'));
      this._router.navigate(['/app']);
    } catch (error: any) {
      let message = this.t('auth.register.errors.failed');

      if (error.code === 'auth/email-already-in-use') {
        message = this.t('auth.register.errors.emailInUse');
      } else if (error.code === 'auth/invalid-email') {
        message = this.t('auth.register.errors.invalidEmail');
      } else if (error.code === 'auth/weak-password') {
        message = this.t('auth.register.errors.passwordTooWeak');
      } else if (error.code === 'auth/too-many-requests') {
        message = this.t('auth.common.errors.tooManyRequests');
      }

      this.errorMessage = message;
      this.notification.showError(message, this.t('auth.register.errorTitle'));
    } finally {
      this.loading = false;
    }
  }
}
