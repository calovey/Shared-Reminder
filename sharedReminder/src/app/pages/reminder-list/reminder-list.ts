import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { distinctUntilChanged, map, Subscription } from 'rxjs';
import { Reminder } from '../../core/models/reminderModel';
import { NotificationService } from '../../core/services/notificationService';
import { ReminderService } from '../../core/services/reminderService';
import { WorkspaceService } from '../../core/services/workspaceService';

@Component({
  standalone: true,
  selector: 'app-reminder-list',
  imports: [CommonModule, FormsModule, TranslocoModule],
  templateUrl: './reminder-list.html',
  styleUrl: './reminder-list.scss',
})
export class ReminderListComponent implements OnInit, OnDestroy {
  workspaceCode = '';
  reminders: Reminder[] = [];
  newReminder = '';

  private remindersSubscription?: Subscription;
  private routeSubscription?: Subscription;

  constructor(
    private _reminderService: ReminderService,
    private _workspaceService: WorkspaceService,
    private _notification: NotificationService,
    private _transloco: TranslocoService,
    private _route: ActivatedRoute,
    private _router: Router,
    private _cdr: ChangeDetectorRef,
  ) { }

  ngOnInit() {
    // The URL (/app/reminders/:code) decides which workspace is shown.
    this.routeSubscription = this._route.paramMap
      .pipe(map((params) => params.get('code')), distinctUntilChanged())
      .subscribe((code) => this.openWorkspace(code));
  }

  ngOnDestroy() {
    this.routeSubscription?.unsubscribe();
    this.remindersSubscription?.unsubscribe();
  }

  private async openWorkspace(rawCode: string | null) {
    try {
      if (!rawCode) {
        const code = await this._workspaceService.getOrCreateWorkspace();
        this._router.navigate(['/app/reminders', code], { replaceUrl: true });
        return;
      }

      const code = this._workspaceService.normalizeCode(rawCode);
      await this._workspaceService.ensureLoaded();

      if (this._workspaceService.hasWorkspace(code)) {
        await this._workspaceService.setActiveWorkspace(code);
      } else {
        // Opened via a shared link: join and add it to the sidebar.
        await this._workspaceService.joinWorkspace(code);
        this._notification.showSuccess(
          this._transloco.translate('workspaceDialog.join.success.message', { code }),
          this._transloco.translate('workspaceDialog.join.success.title'),
        );
      }

      this.workspaceCode = code;
      this.reminders = [];
      this.loadReminders();
    } catch (err) {
      console.error(err);
      this._notification.showError(this._transloco.translate('workspaceDialog.join.errors.notFound'));
      this._router.navigate(['/app'], { replaceUrl: true });
    }
  }

  loadReminders() {
    this.remindersSubscription?.unsubscribe();
    this.remindersSubscription = this._reminderService.getReminders(this.workspaceCode).subscribe((items) => {
      this.reminders = items;
      this._cdr.detectChanges();
    });
  }

  async addReminder() {
    if (!this.newReminder.trim()) return;

    await this._reminderService.addReminder(this.workspaceCode, this.newReminder.trim());
    this.newReminder = '';
    this._cdr.detectChanges();
  }

  async toggleComplete(reminder: Reminder) {
    await this._reminderService.toggleComplete(this.workspaceCode, reminder);
    reminder.completed = !reminder.completed;
    this._cdr.detectChanges();
  }

  async deleteReminder(reminder: Reminder) {
    if (!reminder.id) return;

    try {
      await this._reminderService.deleteReminder(this.workspaceCode, reminder.id);
      this.reminders = this.reminders.filter(r => r.id !== reminder.id);
      this._cdr.detectChanges();
    } catch (error) {
      console.error('error', error);
    }
  }
}
