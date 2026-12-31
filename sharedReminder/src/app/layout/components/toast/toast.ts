import { AsyncPipe, CommonModule } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { NotificationService } from '../../../core/services/notification-service';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule, AsyncPipe, TranslocoModule],
  templateUrl: './toast.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './toast.scss',
})
export class ToastComponent {
  protected notificationService = inject(NotificationService);
    private transloco = inject(TranslocoService);
  

  close() {
    this.notificationService.clear();
  }
}
