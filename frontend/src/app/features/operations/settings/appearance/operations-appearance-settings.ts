import { Component, inject } from '@angular/core';
import { OperationsAppearance } from './operations-appearance';

@Component({
  selector: 'app-operations-appearance-settings',
  template: `
    <section class="workflow-card">
      <h2>Apariencia</h2>
      <fieldset class="theme-options">
        <legend>Tema del panel</legend>
        <label>
          <input type="radio" name="operations-theme" [checked]="appearance.theme() === 'light'"
            (change)="appearance.setTheme('light')" />
          Claro
        </label>
        <label>
          <input type="radio" name="operations-theme" [checked]="appearance.theme() === 'dark'"
            (change)="appearance.setTheme('dark')" />
          Oscuro
        </label>
      </fieldset>
    </section>
  `,
  styles: `
    .theme-options {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--ui-space-3);
      max-width: 320px;
      margin: 0;
      padding: 0;
      border: 0;
    }

    legend {
      padding: 0;
      margin-block-end: var(--ui-space-3);
      font-size: var(--ui-text-lead);
      font-weight: var(--ui-weight-heading);
    }

    .workflow-card .theme-options label {
      display: inline-flex;
      align-items: center;
      gap: var(--ui-space-2);
      min-height: var(--ui-control-height);
      padding-inline: var(--ui-space-4);
      border: 1px solid var(--ui-control);
      border-radius: var(--ui-input-radius);
      cursor: pointer;
    }

    .theme-options label:has(input:checked) {
      border-color: var(--ui-focus);
      background: var(--ui-accent-soft);
    }

    .theme-options input {
      margin: 0;
      accent-color: var(--ui-focus);
    }
  `,
})
export class OperationsAppearanceSettings {
  protected readonly appearance = inject(OperationsAppearance);
}
