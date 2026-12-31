import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ICONS, IconName } from './icons';

/**
 * An inline SVG icon that behaves like the old Font Awesome <i> tags: its size
 * follows the font size (1em high, 1.25em wide) and its colour the text colour,
 * so classes like `text-lg text-gray-400` work on it as before.
 */
@Component({
  selector: 'app-icon',
  template: `
    <svg [attr.viewBox]="icon().viewBox" fill="currentColor" aria-hidden="true" focusable="false"
      class="block h-[1em] w-[1.25em]">
      <path [attr.d]="icon().path" />
    </svg>
  `,
  host: { class: 'inline-block leading-none align-[-0.125em]' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly icon = computed(() => ICONS[this.name()]);
}
