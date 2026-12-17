import { createTransientNotice } from '../../../../services/transient-notice';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OperationsSettings, PaymentMethod } from '../../../../models/workflow.models';
import { LocalOperationsApi } from '../../../../services/local-operations-api.service';
import { RecordDialog } from '../../../../components/record-dialog/record-dialog';
import { RemovalConfirmation } from '../../../../services/removal-confirmation.service';
import { DEFAULT_KITCHEN_TIMING, KitchenState } from '../../kitchen/kitchen-timing.models';

@Component({
  selector: 'app-operations-settings',
  imports: [FormsModule, RecordDialog],
  templateUrl: './operations-settings.html',
  styles: `
    :host { display: block; min-width: 0; container-type: inline-size; }

    .operation-settings-grid {
      display: grid;
      align-items: start;
      gap: var(--ui-section-gap);
    }

    .operation-settings-grid :is(th, td) { padding-inline: var(--ui-space-3); }
    .timing-limit small { display: block; white-space: nowrap; }
    .printer-name { overflow-wrap: anywhere; }
    .printer-actions { display: flex; flex-wrap: wrap; gap: var(--ui-space-2); }

    @container (min-width: 980px) {
      .operation-settings-grid { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }
    }

    @media (max-width: 720px) {
      .operation-settings-grid .workflow-table table { min-width: 0; }
      .timing-table :is(table, tbody) { display: block; }
      .timing-table thead {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
      .timing-table tbody tr {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        align-items: center;
        gap: var(--ui-space-2) var(--ui-space-3);
        padding: var(--ui-space-3);
      }
      .timing-table tbody tr + tr { border-top: 1px solid var(--ui-line); }
      .timing-table tbody :is(th, td) { padding: 0; border: 0; }
      .timing-table tbody td:last-child { grid-row: 1; grid-column: 2; justify-self: end; }
      .timing-limit { grid-column: 1 / -1; }
      .timing-table td[data-label]::before {
        content: attr(data-label);
        display: block;
        font-size: var(--ui-text-sm);
        font-weight: var(--ui-weight-label);
      }
      .printer-actions { flex-direction: column; align-items: flex-start; }
    }

    @media (max-width: 540px) {
      .operation-settings-grid { gap: var(--ui-space-3); }
    }
  `,
})
export class OperationsSettingsPanel implements OnInit {
  private readonly api = inject(LocalOperationsApi);
  private readonly confirmation = inject(RemovalConfirmation);
  readonly data = signal<OperationsSettings | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  private readonly successNotice = createTransientNotice();
  readonly notice = this.successNotice.value;
  readonly editor = signal<'methods' | 'printers' | 'timing' | null>(null);
  readonly timingStates: { id: KitchenState; label: string }[] = [
    { id: 'pending', label: 'Pendientes' },
    { id: 'preparing', label: 'Preparando' },
    { id: 'ready', label: 'Listos' },
  ];
  readonly timingState = signal<KitchenState>('pending');
  readonly selectedTimingState = computed(() => this.timingStates.find(state => state.id === this.timingState())!);
  timing = structuredClone(DEFAULT_KITCHEN_TIMING);
  readonly editorTitle = computed(() => {
    switch (this.editor()) {
      case 'methods': return this.editingMethod ? 'Editar medio de pago' : 'Nuevo medio de pago';
      case 'printers': return 'Configurar impresora';
      case 'timing': return 'Editar alerta · ' + this.selectedTimingState().label;
      default: return '';
    }
  });
  readonly mode = input<'operation' | 'payments'>('operation');
  method: PaymentMethod = this.newMethod();
  editingMethod = false;
  printer = { code: '', printer: '' };

  ngOnInit(): void { void this.save(); }

  async removeRecord(kind: string, key: string, name: string): Promise<void> {
    if (this.busy()) return;
    const message = kind === 'routes' ? 'Se eliminará la asignación de «' + name + '». Los nuevos pedidos de esa categoría irán a Cocina.'
      : kind === 'printers' ? 'Se quitará la impresora configurada en «' + name + '». El centro se conservará.'
      : 'Se eliminará «' + name + '» si no tiene registros relacionados. Esta acción no se puede deshacer.';
    if (!(await this.confirmation.ask('Eliminar configuración', message))) return;
    this.busy.set(true); this.error.set('');
    try {
      this.data.set(await this.api.workflow<OperationsSettings>('/operations-settings/remove/' + kind + '/' + encodeURIComponent(key), {}));
      this.successNotice.show('Configuración eliminada.');
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo eliminar la configuración.'); }
    finally { this.busy.set(false); }
  }

  newMethod(): PaymentMethod { return { code: '', name: '', cash: false, active: true }; }

  async save(tab?: 'methods' | 'printers' | 'kitchen-timing'): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.successNotice.show('');
    try {
      const models = { methods: this.method, printers: this.printer, 'kitchen-timing': { revision: this.timing.revision, limits: this.timing.limits } };
      const data = await this.api.workflow<OperationsSettings>(tab ? '/operations-settings/' + tab : '/operations-settings', tab ? models[tab] : undefined);
      this.data.set(data);
      if (tab) {
        this.successNotice.show('Configuración guardada.');
        this.editor.set(null);
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo cargar la configuración.');
    } finally {
      this.busy.set(false);
    }
  }

  selectPrinter(code: string): void {
    this.printer = { code, printer: this.data()?.centers.find((entry) => entry.code === code)?.printer ?? '' };
  }

  openTimingEditor(state: KitchenState): void {
    if (this.busy() || !this.data()?.kitchenTiming?.available) return;
    this.timingState.set(state);
    this.openEditor('timing');
  }

  openEditor(editor: 'methods' | 'printers' | 'timing'): void {
    if (this.busy()) return;
    this.error.set('');
    if (editor === 'timing') this.timing = structuredClone(this.data()?.kitchenTiming ?? DEFAULT_KITCHEN_TIMING);
    this.editor.set(editor);
  }
}
