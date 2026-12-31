import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { NotificationService } from '../../core/services/notification-service';
import { WorkspaceJoinError, WorkspaceService } from '../../core/services/workspace-service';

export type WorkspaceDialogMode = 'create' | 'join';

export interface WorkspaceDialogData {
  mode: WorkspaceDialogMode;
}

/** Closes with the code of the workspace to open, or undefined when cancelled. */
@Component({
  standalone: true,
  selector: 'app-workspace-dialog',
  imports: [CommonModule, FormsModule, TranslocoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './workspace-dialog.html',
})
export class WorkspaceDialog {
  mode: WorkspaceDialogMode;

  name = '';
  code = '';
  error = '';
  isSaving = false;

  constructor(
    private _dialogRef: DialogRef<string, WorkspaceDialog>,
    private _workspaceService: WorkspaceService,
    private _notification: NotificationService,
    private _transloco: TranslocoService,
    private _cdr: ChangeDetectorRef,
    @Inject(DIALOG_DATA) data: WorkspaceDialogData,
  ) {
    this.mode = data?.mode ?? 'create';
  }

  get canSubmit(): boolean {
    if (this.isSaving) return false;
    return this.mode === 'create' || this._workspaceService.isValidCode(this.code);
  }

  onCodeChange(value: string) {
    this.code = this._workspaceService.normalizeCode(value).slice(0, 6);
    this.error = '';
  }

  cancel() {
    this._dialogRef.close();
  }

  async submit() {
    if (!this.canSubmit) {
      if (this.mode === 'join') this.error = this.t('workspaceDialog.join.errors.invalid');
      return;
    }

    this.isSaving = true;
    this.error = '';
    this._cdr.detectChanges();

    try {
      const code = this.mode === 'create'
        ? await this.create()
        : await this.join();

      this._dialogRef.close(code);
    } catch (err) {
      this.error = this.getErrorMessage(err);
    } finally {
      this.isSaving = false;
      this._cdr.detectChanges();
    }
  }

  private async create(): Promise<string> {
    const code = await this._workspaceService.createWorkspace(this.name);
    this._notification.showSuccess(
      this.t('workspaceDialog.create.success.message'),
      this.t('workspaceDialog.create.success.title'),
    );
    return code;
  }

  private async join(): Promise<string> {
    const result = await this._workspaceService.joinWorkspace(this.code, this.name);

    if (result.alreadyInList) {
      this._notification.showInfo(this.t('workspaceDialog.join.alreadyInList'));
    } else {
      this._notification.showSuccess(
        this.t('workspaceDialog.join.success.message', { code: result.code }),
        this.t('workspaceDialog.join.success.title'),
      );
    }

    return result.code;
  }

  private getErrorMessage(err: unknown): string {
    if (err instanceof WorkspaceJoinError) {
      return err.reason === 'NOT_FOUND'
        ? this.t('workspaceDialog.join.errors.notFound')
        : this.t('workspaceDialog.join.errors.invalid');
    }

    console.error(err);
    return this.mode === 'create'
      ? this.t('workspaceDialog.create.error')
      : this.t('workspaceDialog.join.errors.generic');
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this._transloco.translate(key, params);
  }
}
