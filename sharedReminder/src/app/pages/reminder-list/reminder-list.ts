import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { distinctUntilChanged, map, Subscription } from 'rxjs';
import { Reminder } from '../../core/models/reminder-model';
import { NotificationService } from '../../core/services/notification-service';
import { ReminderService } from '../../core/services/reminder-service';
import { WorkspaceService } from '../../core/services/workspace-service';

@Component({
  standalone: true,
  selector: 'app-reminder-list',
  imports: [CommonModule, FormsModule, TranslocoModule],
  templateUrl: './reminder-list.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './reminder-list.scss',
})
export class ReminderListComponent implements OnInit, OnDestroy {
  workspaceCode = '';
  reminders: Reminder[] = [];
  newReminder = '';

  /** Optional time for the new reminder ('YYYY-MM-DDTHH:mm', local time). */
  newReminderTime = '';
  showNewTime = false;

  /** Reminder whose time is being edited inline. */
  editingTimeId: string | null = null;
  editTimeValue = '';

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

    const remindAt = this.showNewTime ? this.parseInput(this.newReminderTime) : null;
    if (remindAt && remindAt.getTime() <= Date.now()) {
      this._notification.showWarning(this._transloco.translate('reminders.time.pastError'));
      return;
    }

    try {
      await this._reminderService.addReminder(this.workspaceCode, this.newReminder.trim(), remindAt);
      this.newReminder = '';
      this.newReminderTime = '';
      this.showNewTime = false;
    } catch (err) {
      console.error(err);
      this._notification.showError(this._transloco.translate('reminders.time.saveError'));
    }
    this._cdr.detectChanges();
  }

  // ---- Reminder time ----

  toggleNewTime() {
    this.showNewTime = !this.showNewTime;
    if (this.showNewTime && !this.newReminderTime) {
      this.newReminderTime = this.toInputValue(this.defaultTime());
    }
  }

  startEditTime(reminder: Reminder) {
    if (!reminder.id) return;
    this.editingTimeId = reminder.id;
    this.editTimeValue = this.toInputValue(reminder.remindAt?.toDate() ?? this.defaultTime());
  }

  cancelEditTime() {
    this.editingTimeId = null;
    this.editTimeValue = '';
  }

  async saveEditTime(reminder: Reminder) {
    const remindAt = this.parseInput(this.editTimeValue);
    if (!remindAt) return;

    if (remindAt.getTime() <= Date.now()) {
      this._notification.showWarning(this._transloco.translate('reminders.time.pastError'));
      return;
    }

    await this.updateTime(reminder, remindAt);
  }

  async clearTime(reminder: Reminder) {
    await this.updateTime(reminder, null);
  }

  private async updateTime(reminder: Reminder, remindAt: Date | null) {
    if (!reminder.id) return;

    try {
      await this._reminderService.setReminderTime(this.workspaceCode, reminder.id, remindAt);
      this.cancelEditTime();
    } catch (err) {
      console.error(err);
      this._notification.showError(this._transloco.translate('reminders.time.saveError'));
    }
    this._cdr.detectChanges();
  }

  isOverdue(reminder: Reminder): boolean {
    const at = reminder.remindAt?.toDate();
    return !!at && !reminder.completed && at.getTime() < Date.now();
  }

  /** "Today 14:30", "Tomorrow 09:00" or a short date + time in the active language. */
  formatTime(reminder: Reminder): string {
    const at = reminder.remindAt?.toDate();
    if (!at) return '';

    const lang = this._transloco.getActiveLang();
    const time = at.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });

    const today = new Date();
    const tomorrow = new Date();
    tomorrow.setDate(today.getDate() + 1);

    if (at.toDateString() === today.toDateString()) {
      return this._transloco.translate('reminders.time.today', { time });
    }
    if (at.toDateString() === tomorrow.toDateString()) {
      return this._transloco.translate('reminders.time.tomorrow', { time });
    }

    const sameYear = at.getFullYear() === today.getFullYear();
    const date = at.toLocaleDateString(lang, {
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
    return `${date} ${time}`;
  }

  /** Earliest value the time pickers accept (now). */
  get minTime(): string {
    return this.toInputValue(new Date());
  }

  /** Default suggestion: the next full hour. */
  private defaultTime(): Date {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d;
  }

  /** Date -> 'YYYY-MM-DDTHH:mm' in local time, for <input type="datetime-local">. */
  private toInputValue(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  private parseInput(value: string): Date | null {
    if (!value) return null;
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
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
