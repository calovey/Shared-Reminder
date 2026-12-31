import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';

/** Translation keys of the texts shown in the dialog. */
export interface ConfirmDialogData {
  title: string;
  message: string;
  confirm: string;
  cancel: string;
}

/** Small yes/no dialog. Closes with true when confirmed; anything else means cancelled. */
@Component({
  standalone: true,
  selector: 'app-confirm-dialog',
  imports: [TranslocoModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './confirm-dialog.html',
})
export class ConfirmDialog {
  readonly data = inject<ConfirmDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean, ConfirmDialog>>(DialogRef);

  confirm() {
    this.dialogRef.close(true);
  }

  cancel() {
    this.dialogRef.close(false);
  }
}
