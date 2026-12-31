import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LanguageSwitcherComponent } from '../../layout/components/language-switcher/language-switcher';

@Component({
  selector: 'app-auth-shell',
  standalone: true,
  imports: [RouterOutlet, LanguageSwitcherComponent],
  templateUrl: './auth-shell.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './auth-shell.scss',
})
export class AuthShellComponent { }
