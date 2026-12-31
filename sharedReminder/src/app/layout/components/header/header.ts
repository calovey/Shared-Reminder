import { Dialog } from '@angular/cdk/dialog';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, inject, Output, ChangeDetectionStrategy } from '@angular/core';
import { Auth, signOut } from '@angular/fire/auth';
import { Router } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ThemeService } from '../../../core/services/theme-service';
import { LOGGING_OUT } from '../../../auth-guard';
import { PushService } from '../../../core/services/push-service';
import { ConfirmDialog, ConfirmDialogData } from '../../../pages/confirm-dialog/confirm-dialog';
import { ShareCodeDialog } from '../../../pages/share-code-dialog/share-code';
import { LanguageSwitcherComponent } from '../language-switcher/language-switcher';

@Component({
  standalone: true,
  selector: 'app-header',
  imports: [CommonModule, LanguageSwitcherComponent, TranslocoModule],
  templateUrl: './header.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './header.scss',
})
export class HeaderComponent {
  theme$;

  private auth = inject(Auth);
  private push = inject(PushService);

  constructor(
    private _dialog: Dialog,
    private _theme: ThemeService,
    private _router: Router
  ) {
    this.theme$ = this._theme.theme$;
  }

  @Output() menuClick = new EventEmitter<void>();

  toggleTheme() {
    this._theme.toggleTheme();
  }

  onMenuClick() {
    this.menuClick.emit();
  }

  onShare() {
    this._dialog.open(ShareCodeDialog, {
      backdropClass: 'bg-black/40',
    });
  }

  async onLogout() {
    const confirmRef = this._dialog.open<boolean, ConfirmDialogData>(ConfirmDialog, {
      data: {
        title: 'header.logoutConfirm.title',
        message: 'header.logoutConfirm.message',
        confirm: 'header.logout',
        cancel: 'header.logoutConfirm.cancel',
      },
      role: 'alertdialog',
      ariaLabelledBy: 'confirm-dialog-title',
      backdropClass: 'bg-black/40',
    });

    if (!(await firstValueFrom(confirmRef.closed))) return;

    try {
      await this._router.navigate(['/login'], { state: { [LOGGING_OUT]: true } });
      // Stop notifications for this account on this device before signing out.
      await this.push.unregisterOnLogout();
      await signOut(this.auth);
    } catch (error) {
      console.error('Cikis yapilirken hata olustu:', error);
    }
  }
}
