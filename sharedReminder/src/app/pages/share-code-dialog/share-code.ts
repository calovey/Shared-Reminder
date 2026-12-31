import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectorRef, Component, ChangeDetectionStrategy } from '@angular/core';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { WorkspaceService } from '../../core/services/workspace-service';
import { Icon } from '../../shared/icon/icon';

@Component({
  standalone: true,
  selector: 'app-share-code-dialog',
  imports: [TranslocoModule, Icon],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './share-code.html',
})
export class ShareCodeDialog {

  isLoading = true;
  copied = false;
  workspaceCode = '';

  /** The system share sheet (Web Share API): phones and some desktop browsers. */
  readonly canShareNatively = typeof navigator.share === 'function';
  whatsappUrl = '';
  telegramUrl = '';

  constructor(
    private dialogRef: DialogRef<ShareCodeDialog>,
    private _cdr: ChangeDetectorRef,
    private _workspaceService: WorkspaceService,
    private _transloco: TranslocoService,
  ) { }

  async ngOnInit() {
    this.isLoading = true;

    // min 300-500ms spinner
    setTimeout(async () => {
      try {
        this.workspaceCode = await this._workspaceService.getOrCreateWorkspace();
        this.buildShareLinks();
        this.isLoading = false;
        this._cdr.detectChanges();
      } catch (err) {
        console.error(err);
        this.isLoading = false;
        this._cdr.detectChanges();
      }
    }, 400);
  }

  close() {
    this.dialogRef.close();
  }

  async copyCode() {
    if (this.copied) return;
    if (!this.workspaceCode) return;

    await navigator.clipboard.writeText(this.workspaceCode);

    this.copied = true;
    this._cdr.detectChanges();

    if (navigator.vibrate) navigator.vibrate(56);

    setTimeout(() => {
      this.copied = false;
      this._cdr.detectChanges();
    }, 2000);
  }

  async shareNatively() {
    if (!this.workspaceCode) return;

    try {
      await navigator.share({
        title: 'Shared Reminder',
        text: this.shareMessage(),
        url: this.inviteLink(),
      });
    } catch (err) {
      // Closing the share sheet rejects with AbortError: nothing to report.
      if ((err as DOMException)?.name !== 'AbortError') console.error(err);
    }
  }

  /** Opening this link joins the list (see the reminders/:code route). */
  private inviteLink(): string {
    return `${window.location.origin}/app/reminders/${this.workspaceCode}`;
  }

  private shareMessage(): string {
    return this._transloco.translate('shareCode.message', { code: this.workspaceCode });
  }

  private buildShareLinks() {
    if (!this.workspaceCode) return;

    const link = this.inviteLink();
    const message = this.shareMessage();

    this.whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${message}\n${link}`)}`;
    this.telegramUrl =
      `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(message)}`;
  }
}
