import { Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './components/header/header';
import { CommonModule } from '@angular/common';
import { SidebarComponent } from './components/sidebar/sidebar';
import { PushService } from '../core/services/push-service';

@Component({
  standalone: true,
  selector: 'app-main-layout',
  imports: [RouterOutlet, HeaderComponent, CommonModule, SidebarComponent],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.scss',
})

export class MainLayout implements OnInit {
  sidebarOpen = false;

  private readonly push = inject(PushService);

  ngOnInit() {
    // Signed in (auth guard): refresh this device's push token if it was enabled before.
    this.push.init();
  }

  toggleSidebar() {
    this.sidebarOpen = !this.sidebarOpen;
  }

  closeSidebar() {
    if (window.innerWidth < 1024) {
      this.sidebarOpen = false;
    }
  }
}
