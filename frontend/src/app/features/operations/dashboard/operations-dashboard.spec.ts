import { registerLocaleData } from '@angular/common';
import localeEsPe from '@angular/common/locales/es-PE';
import { TestBed } from '@angular/core/testing';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { OperationsDashboard, DashboardData } from './operations-dashboard';
import { OperationsPanel } from '../shell/operations-panel';
import { signal } from '@angular/core';

describe('Operations dashboard', () => {
  registerLocaleData(localeEsPe);
  let request: jasmine.Spy;
  let role = 'admin';
  const summary: DashboardData = {
    day: '2026-11-28', generatedAt: '2026-11-28T17:00:00Z',
    attention: { todayOrders: 3, pending: 1, preparing: 1, ready: 1, delayed: 1 },
    tables: { occupied: 1, available: 2, unassigned: 0 },
    money: { collectedCents: 1200, unpaidCents: 2400, unpaidOrders: 2 }, cash: null,
    dailyCollections: [{ day: '2026-11-27', amountCents: 2400 }, { day: '2026-11-28', amountCents: 1200 }],
    topDishes: { range: 'today', items: [{ name: 'Plato de prueba', quantity: 2 }] },
  };
  beforeEach(() => {
    role = 'admin';
    request = jasmine.createSpy().and.resolveTo(summary);
    TestBed.configureTestingModule({ imports: [OperationsDashboard], providers: [
      { provide: LocalOperationsApi, useValue: { user: () => ({ role }), initialized: signal(true), workflow: request } },
    ] });
  });
  async function open() {
    const fixture = TestBed.createComponent(OperationsDashboard);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    return fixture;
  }
  it('describes delays using configured state limits without a fixed twenty-minute rule', async () => {
    const fixture = await open();
    const alert = fixture.componentInstance.alerts().find(entry => entry.title === 'Pedidos con demora')!;
    expect(alert.page).toBe('kitchen');
    expect(alert.text).toContain('1 pedido superó el tiempo configurado para su estado');
    expect(alert.text).not.toContain('20 min');
    fixture.destroy();
  });
  it('shows real amounts separately, navigates to the right module and changes ranking period', async () => {
    const fixture = await open();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Cobrado hoy');
    expect(root.textContent).toContain('Pendiente de cobro');
    expect(root.textContent).toContain('No hay un turno abierto');
    expect(root.textContent).toContain('Plato de prueba');
    expect(root.querySelector('.dashboard-shortcuts')).toBeNull();
    expect(root.querySelector('.priority-center')!.compareDocumentPosition(root.querySelector('.dashboard-stats')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(root.querySelector('.priority-alert.urgent h3')?.textContent).toContain('Pedidos con demora');
    expect(root.querySelectorAll('.collection-bars li').length).toBe(2);
    expect(root.querySelector('.order-donut')?.getAttribute('aria-label')).toBe('1 pendientes, 1 preparando, 1 listos');
    expect(fixture.componentInstance.collectionBars().map(day => day.percent)).toEqual([100, 50]);
    const nav = jasmine.createSpy();
    fixture.componentInstance.navigateTo.subscribe(nav);
    root.querySelector<HTMLButtonElement>('.dashboard-stat')!.click();
    expect(nav).toHaveBeenCalledWith('cash-payments');
    root.querySelectorAll<HTMLButtonElement>('.dashboard-range button')[1].click();
    await fixture.whenStable();
    expect(request).toHaveBeenCalledWith('/dashboard?range=week');
    fixture.destroy();
  });
  it('shows only kitchen operations when the server returns kitchen-scoped data', async () => {
    role = 'kitchen';
    request.and.resolveTo({ day: summary.day, generatedAt: summary.generatedAt, attention: summary.attention });
    const fixture = await open();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Pedidos en curso');
    expect(text).not.toContain('Cobrado hoy');
    expect(text).not.toContain('Cobrar pedidos');
    expect(text).not.toContain('Tomar pedido en Salón');
    expect(text).not.toContain('Platos más vendidos');
    fixture.destroy();
  });
  it('reports failure without replacing last known totals with zero', async () => {
    const fixture = await open();
    request.and.rejectWith(new Error('Sin conexión'));
    await fixture.componentInstance.load(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Se muestran los últimos datos');
    expect(fixture.componentInstance.data()?.money?.collectedCents).toBe(1200);
    fixture.destroy();
  });
  it('shows no false urgent alerts or misleading charts when the area has no activity', async () => {
    role = 'kitchen';
    request.and.resolveTo({ day: summary.day, generatedAt: summary.generatedAt,
      attention: { todayOrders: 0, pending: 0, preparing: 0, ready: 0, delayed: 0 } });
    const fixture = await open();
    expect(fixture.nativeElement.querySelector('.priority-alert')).toBeNull();
    expect(fixture.nativeElement.querySelector('.priority-clear')?.textContent).toContain('Sin alertas pendientes');
    expect(fixture.nativeElement.querySelector('.order-donut')).toBeNull();
    expect(fixture.nativeElement.querySelector('.collections-chart')).toBeNull();
    expect(fixture.componentInstance.orderTotal()).toBe(0);
    fixture.destroy();
  });
  it('opens Dashboard by default for every staff role while preserving valid module links', async () => {
    const original = window.location.href;
    const fixture = TestBed.createComponent(OperationsPanel);
    const panel = fixture.componentInstance;
    try {
      for (const staffRole of ['admin', 'waiter', 'kitchen', 'cashier', 'stock']) {
        role = staffRole;
        window.history.replaceState(null, '', '/administrar');
        await panel.syncViewFromUrl();
        expect(panel.navigation.page()).toBe('dashboard');
        expect(window.location.pathname).toBe('/administrar/inicio');
      }
      role = 'admin';
      window.history.replaceState(null, '', '/administrar/caja/turno');
      await panel.syncViewFromUrl();
      expect(panel.navigation.page()).toBe('cash');
    } finally { fixture.destroy(); window.history.replaceState(null, '', original); }
  });
});
