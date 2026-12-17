import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';

type OperationsThemePreference = 'light' | 'dark';
const THEME_PREFERENCE_KEY = 'laestacion365:operations-theme';

@Injectable()
export class OperationsAppearance {
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly preference = signal(this.readTheme());
  readonly theme = this.preference.asReadonly();

  setTheme(theme: OperationsThemePreference): void {
    this.preference.set(theme);
    try {
      this.browser?.localStorage.setItem(THEME_PREFERENCE_KEY, theme);
    } catch {
      // The panel can still change themes when the browser blocks storage.
    }
  }

  private readTheme(): OperationsThemePreference {
    try {
      return this.browser?.localStorage.getItem(THEME_PREFERENCE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }
}
