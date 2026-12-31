import { Dialog } from '@angular/cdk/dialog';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { APP_VERSION } from '../../../core/version';
import { NotificationService } from '../../../core/services/notification-service';
import { PushService } from '../../../core/services/push-service';
import { WorkspaceEntry, WorkspaceService } from '../../../core/services/workspace-service';
import { WorkspaceDialog, WorkspaceDialogMode } from '../../../pages/workspace-dialog/workspace-dialog';

@Component({
  standalone: true,
  selector: 'app-sidebar',
  imports: [CommonModule, FormsModule, TranslocoModule],
  templateUrl: './sidebar.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './sidebar.scss',
})
export class SidebarComponent {
  @Input() isOpen = false;
  @Output() closeMenu = new EventEmitter<void>();

  workspaces$;
  activeCode$;
  pushState$;

  /** Shown at the bottom of the sidebar. */
  readonly version = APP_VERSION;

  /** Code of the item whose "remove from list" confirmation is open. */
  confirmRemoveCode: string | null = null;

  /** Code of the item being renamed inline, and the name being typed. */
  editingCode: string | null = null;
  editName = '';

  constructor(
    private _router: Router,
    private _dialog: Dialog,
    private _workspaceService: WorkspaceService,
    private _notification: NotificationService,
    private _transloco: TranslocoService,
    private _push: PushService,
  ) {
    this.workspaces$ = this._workspaceService.workspaces$;
    this.activeCode$ = this._workspaceService.activeWorkspaceCode$;
    this.pushState$ = this._push.state$;
  }

  async onEnablePush() {
    try {
      const enabled = await this._push.enable();
      if (enabled) {
        this._notification.showSuccess(this._transloco.translate('push.enabledMessage'));
      }
    } catch (err) {
      console.error('Enabling push failed', err);
      this._notification.showError(`${this._transloco.translate('push.error')} (${this.errorCode(err)})`);
    }
  }

  /** Short reason shown in the toast, e.g. "permission-denied" or "messaging/token-subscribe-failed". */
  private errorCode(err: unknown): string {
    const e = err as { code?: string; message?: string };
    return e?.code ?? e?.message?.slice(0, 80) ?? 'unknown';
  }

  async onDisablePush() {
    try {
      await this._push.disable();
    } catch (err) {
      console.error(err);
      this._notification.showError(this._transloco.translate('push.error'));
    }
  }

  onListClick(item: WorkspaceEntry) {
    this.confirmRemoveCode = null;
    this._router.navigate(['/app/reminders', item.code]);
    this.closeMenu.emit();
  }

  onNewList() {
    this.openDialog('create');
  }

  onJoinWithCode() {
    this.openDialog('join');
  }

  startRename(item: WorkspaceEntry, event: Event) {
    event.stopPropagation();
    this.confirmRemoveCode = null;
    this.editingCode = item.code;
    this.editName = item.name;

    // Focus the input once it is rendered.
    setTimeout(() => {
      const input = document.getElementById(`rename-${item.code}`) as HTMLInputElement | null;
      input?.focus();
      input?.select();
    });
  }

  cancelRename() {
    this.editingCode = null;
    this.editName = '';
  }

  async saveRename(item: WorkspaceEntry) {
    // Enter and blur can both fire; only the first one saves.
    if (this.editingCode !== item.code) return;

    const name = this.editName.trim();
    this.cancelRename();

    if (name === item.name) return;

    try {
      await this._workspaceService.renameWorkspace(item.code, name);
    } catch (err) {
      console.error(err);
      this._notification.showError(this._transloco.translate('sidebar.renameError'));
    }
  }

  onRenameKeydown(item: WorkspaceEntry, event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.saveRename(item);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelRename();
    }
  }

  askRemove(item: WorkspaceEntry, event: Event) {
    event.stopPropagation();
    this.cancelRename();
    this.confirmRemoveCode = item.code;
  }

  cancelRemove(event: Event) {
    event.stopPropagation();
    this.confirmRemoveCode = null;
  }

  async confirmRemove(item: WorkspaceEntry, event: Event) {
    event.stopPropagation();
    this.confirmRemoveCode = null;

    try {
      const wasActive = this._workspaceService.activeWorkspaceCode === item.code;
      const next = await this._workspaceService.removeWorkspace(item.code);

      if (wasActive) {
        this._router.navigate(next ? ['/app/reminders', next] : ['/app']);
      }
    } catch (err) {
      console.error(err);
      this._notification.showError(this._transloco.translate('sidebar.removeError'));
    }
  }

  private openDialog(mode: WorkspaceDialogMode) {
    const ref = this._dialog.open<string>(WorkspaceDialog, {
      data: { mode },
      backdropClass: 'bg-black/40',
    });

    ref.closed.subscribe((code) => {
      if (!code) return;
      this._router.navigate(['/app/reminders', code]);
      this.closeMenu.emit();
    });
  }
}
