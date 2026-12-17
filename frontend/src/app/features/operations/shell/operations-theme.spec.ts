import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { StaffOrder } from '../../../models/operations.models';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { OperationsCash } from '../cash/operations-cash';
import { OperationsInventory } from '../inventory/operations-inventory';
import { OperationsKitchen } from '../kitchen/board/operations-kitchen';
import { OperationsSalon } from '../salon/operations-salon';
import { OperationsTheme } from './operations-theme';
import { OperationsHistory } from '../history/operations-history';
import { OperationsHistoryState } from '../history/operations-history-state';
import { OperationsTeam } from '../settings/team/operations-team';
import { OperationsNotices } from '../shared/operations-notices';

@Component({
  imports: [OperationsTheme, OperationsCash, OperationsInventory, OperationsKitchen, OperationsSalon, OperationsHistory, OperationsTeam],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <app-operations-panel><app-operations-theme><main class="ops-layout">
      <app-operations-cash page="cash-templates" />
      <app-operations-inventory page="inventory-suppliers" />
      <app-operations-salon [orders]="[]" />
      <app-operations-kitchen [orders]="orders" [now]="now" [canPrepare]="true" />
      <app-operations-history />
      <app-operations-team />
    </main></app-operations-theme></app-operations-panel>
    <section class="public-probe workflow-card"><button class="ops-primary">Carta</button></section>`,
})
class ThemeHarness {
  readonly now = Date.parse('2026-12-01T12:30:00-05:00');
  readonly orders = (['pending', 'preparing', 'ready'] as const).map<StaffOrder>((status, index) => ({
    id: index + 1, number: '000' + (index + 1), status, method: 'table', tableLabel: 'M1',
    createdAt: '2026-12-01T12:00:00-05:00',
    updatedAt: '2026-12-01T12:00:00-05:00', customerName: '', customerPhone: '', address: null,
    reference: null, payment: null, trackingId: 'style-test', subtotalCents: 0, packagingCents: 0, totalCents: 0, items: [],
    tickets: [{ center: 'kitchen', name: 'Cocina', status, items: [], printer: null,
      startedAt: '2026-12-01T12:00:00-05:00', readyAt: '2026-12-01T12:00:00-05:00' }],
  }));
}

describe('Shared operations styles', () => {
  beforeEach(() => {
    const inventory = { units: [], items: [], suppliers: [], products: [], recipes: [], purchases: [],
      orders: { data: [] }, movements: { data: [] }, batches: { data: [] } };
    TestBed.configureTestingModule({
      imports: [ThemeHarness],
      providers: [OperationsHistoryState, OperationsNotices, { provide: LocalOperationsApi, useValue: {
        user: signal({ id: 1, name: 'Administrador', username: 'admin', role: 'admin', active: true }),
        users: async () => ({ users: [{ id: 2, name: 'Mesero de prueba', username: 'mesero', role: 'waiter', active: true }] }),
        history: async () => ({ orders: [], pagination: { page: 1, lastPage: 1, total: 0 }, tables: [] }),
        workflow: async (url: string) => url.startsWith('/cash')
          ? { shift: null, templates: [], orders: [], methods: [], history: [], expenses: [], ordersPage: 1 }
          : inventory,
        salonLayout: async () => ({ revision: 1, zones: [{ id: 'a', name: 'Salón A', tables: [{ id: 'm1', label: 'M1' }] }] }),
      } }],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(ThemeHarness);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    return fixture;
  }

  it('uses the same button geometry in cash, inventory and the dining room', async () => {
    const fixture = await render();
    for (const selector of ['app-operations-cash .ops-primary', 'app-operations-inventory .ops-primary', 'app-operations-salon .table-action']) {
      const button = fixture.nativeElement.querySelector(selector) as HTMLButtonElement;
      expect(button).withContext(selector).not.toBeNull();
      const style = getComputedStyle(button);
      expect(style.fontSize).withContext(selector).toBe('15px');
      expect(style.fontWeight).withContext(selector).toBe('700');
      expect(parseFloat(style.minHeight)).withContext(selector).toBeGreaterThanOrEqual(44);
    }
    const root = fixture.nativeElement.querySelector('app-operations-panel') as HTMLElement;
    root.querySelectorAll<HTMLElement>('.ops-primary').forEach(button => button.style.transition = 'none');
    root.style.setProperty('--ui-accent', '#235b6a');
    for (const module of ['app-operations-cash', 'app-operations-inventory']) {
      const button = root.querySelector(module + ' .ops-primary')!;
      expect(getComputedStyle(button).backgroundColor).withContext('Shared accent in ' + module).toBe('rgb(35, 91, 106)');
    }
    fixture.destroy();
  });

  it('keeps form fields readable and validates the same shared control treatment in both dialogs', async () => {
    const fixture = await render();
    const cash = fixture.debugElement.query(By.directive(OperationsCash)).componentInstance as OperationsCash;
    const inventory = fixture.debugElement.query(By.directive(OperationsInventory)).componentInstance as OperationsInventory;
    cash.openEditor('template'); fixture.detectChanges();
    const cashInput = fixture.nativeElement.querySelector('app-operations-cash dialog input') as HTMLInputElement;
    const cashStyle = getComputedStyle(cashInput);
    expect(cashStyle.fontSize).toBe('16px');
    expect(cashStyle.minHeight).toBe('46px');
    expect(cashStyle.borderRadius).toBe('10px');
    inventory.create('suppliers'); fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('app-operations-inventory dialog input') as HTMLInputElement;
    const style = getComputedStyle(input);
    expect([style.fontSize, style.minHeight, style.borderRadius]).toEqual([cashStyle.fontSize, cashStyle.minHeight, cashStyle.borderRadius]);
    expect(style.borderTopColor).toBe(cashStyle.borderTopColor);
    const originalBorder = style.borderTopColor;
    input.style.transition = 'none';
    input.classList.add('ng-invalid', 'ng-touched');
    expect(getComputedStyle(input).borderTopColor).not.toBe(originalBorder);
    fixture.destroy();
  });

  it('aligns table headers and row contents in order history and team permissions', async () => {
    const fixture = await render();
    TestBed.inject(OperationsHistoryState).history.set([
      { ...fixture.componentInstance.orders[0], status: 'delivered' },
    ]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    for (const selector of ['.ops-table', '.permission-summary table']) {
      const table = root.querySelector<HTMLTableElement>(selector)!;
      const headings = Array.from(table.tHead!.rows[0].cells);
      const cells = table.tBodies[0].rows[0].cells;

      expect(cells.length).withContext(selector).toBe(headings.length);
      for (const [index, heading] of headings.entries()) {
        const context = `${selector} ${heading.textContent?.trim()}`;
        const headerStyle = getComputedStyle(heading);
        const cellStyle = getComputedStyle(cells[index]);
        expect(headerStyle.textAlign).withContext(context).toBe('start');
        expect(cellStyle.textAlign).withContext(context).toBe(headerStyle.textAlign);
      }
    }
    fixture.destroy();
  });

  it('preserves the three overdue kitchen colors and leaves public menu styles isolated', async () => {
    const fixture = await render();
    const colors = ['rgb(255, 245, 228)', 'rgb(255, 240, 242)', 'rgb(255, 241, 233)'];
    for (const [index, status] of ['pending', 'preparing', 'ready'].entries()) {
      const ticket = fixture.nativeElement.querySelector('.overdue-' + status) as HTMLElement;
      expect(getComputedStyle(ticket).backgroundColor).withContext(status).toBe(colors[index]);
      expect(getComputedStyle(ticket).borderTopWidth).withContext(status).toBe('2px');
    }
    const publicButton = fixture.nativeElement.querySelector('.public-probe button') as HTMLElement;
    expect(getComputedStyle(publicButton).getPropertyValue('--ui-accent').trim()).toBe('');
    expect(getComputedStyle(publicButton).minHeight).toBe('0px');
    fixture.destroy();
  });

  it('uses dark panel surfaces while keeping the public surface in the light scheme', async () => {
    const fixture = await render();
    const panel = fixture.nativeElement.querySelector('app-operations-panel') as HTMLElement;
    const card = panel.querySelector('.workflow-card')!;
    const publicArea = fixture.nativeElement.querySelector('.public-probe') as HTMLElement;

    expect(getComputedStyle(card).backgroundColor).toBe('rgb(255, 255, 255)');
    panel.classList.add('dark-theme');
    expect(getComputedStyle(card).backgroundColor).toBe('rgb(27, 41, 52)');
    expect(getComputedStyle(panel).colorScheme).toBe('dark');
    expect(getComputedStyle(publicArea).getPropertyValue('--ui-surface').trim()).toBe('');
    fixture.destroy();
  });

  it('adapts the same component styles to phone and laptop widths', async () => {
    const fixture = await render();
    const css = Array.from(document.styleSheets)
      .map(sheet => Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n')).join('\n');
    for (const width of [390, 1366]) {
      const frame = document.createElement('iframe');
      frame.style.cssText = `position:fixed;left:-10000px;width:${width}px;height:900px;border:0`;
      document.body.appendChild(frame);
      try {
        const doc = frame.contentDocument!;
        const style = doc.createElement('style'); style.textContent = css; doc.head.appendChild(style);
        doc.body.appendChild(fixture.nativeElement.cloneNode(true));
        const card = doc.querySelector('.workflow-card')!;
        expect(frame.contentWindow!.getComputedStyle(card).paddingTop)
          .withContext('Card padding at ' + width).toBe(width < 720 ? '18px' : '24px');
        const board = doc.querySelector('.kitchen-board')!;
        const columns = frame.contentWindow!.getComputedStyle(board).gridTemplateColumns.split(' ');
        expect(columns.length).withContext('Kitchen columns at ' + width).toBe(width < 720 ? 1 : 3);
        const teamRow = doc.querySelector('app-operations-team .staff-row')!;
        expect(frame.contentWindow!.getComputedStyle(teamRow).display)
          .withContext('Team layout at ' + width).toBe(width < 720 ? 'grid' : 'flex');
        expect(doc.documentElement.scrollWidth).withContext('Page overflow at ' + width)
          .toBeLessThanOrEqual(width + 1);
      } finally { frame.remove(); }
    }
    fixture.destroy();
  });
});
