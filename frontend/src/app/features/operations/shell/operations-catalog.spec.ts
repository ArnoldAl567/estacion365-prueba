import { OperationsKitchenPage } from '../kitchen/operations-kitchen-page';
import { OperationsOrderCancellation } from '../orders/cancellation/operations-order-cancellation';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { INITIAL_CATALOG } from '../../../data/catalog-seed';
import { DEFAULT_DAILY_PRICES } from '../../../models/catalog.models';
import { StaffOrder, StaffRole } from '../../../models/operations.models';
import { CatalogApiService } from '../../../services/catalog-api.service';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { AdminPanel } from '../../../components/admin-panel/admin-panel';
import { OperationsSalon } from '../salon/operations-salon';
import { OperationsPanel } from './operations-panel';
import { DEFAULT_KITCHEN_TIMING } from '../kitchen/kitchen-timing.models';

describe('Local operations panel', () => {
  const soundKey = 'estacion-ops-sound';
  const themeKey = 'laestacion365:operations-theme';
  const activeOrder: StaffOrder = {
    id: 17, number: '0017', status: 'pending', method: 'table', tableLabel: '1',
    customerName: '', customerPhone: '', payment: null, address: null, reference: null,
    trackingId: 'test-order', subtotalCents: 0, packagingCents: 0, totalCents: 0, items: [],
    createdAt: '2026-11-15T15:00:00Z', updatedAt: '2026-11-15T15:00:00Z',
  };
  let originalUrl: string;

  beforeEach(() => {
    originalUrl = window.location.href;
    window.localStorage.removeItem(soundKey + ':1');
    window.localStorage.removeItem(soundKey + ':2');
    window.localStorage.removeItem(themeKey);
  });
  afterEach(() => {
    window.history.replaceState(null, '', originalUrl);
    window.sessionStorage.removeItem(soundKey);
    window.localStorage.removeItem(soundKey + ':1');
    window.localStorage.removeItem(soundKey + ':2');
    window.localStorage.removeItem(themeKey);
  });

  function configure(role: StaffRole) {
    const user = signal({
      id: 1,
      name: 'Equipo de prueba',
      username: 'prueba',
      role,
      active: true,
    });
    const local = {
      user,
      initialized: signal(true),
      bootstrap: jasmine.createSpy().and.resolveTo(),
      feed: jasmine
        .createSpy()
        .and.resolveTo({ orders: [], summary: { todayCount: 0, todayTotalCents: 0 } }),
      history: jasmine.createSpy().and.resolveTo({
        orders: [], pagination: { page: 1, lastPage: 1, total: 0 },
      }),
      users: jasmine.createSpy().and.resolveTo({ users: [] }),
      workflow: jasmine.createSpy().and.resolveTo({
        from: '2026-11-01', to: '2026-11-15',
        days: [{ day: '2026-11-07', amount_cents: 4700, orders: 1 }],
        payments: [], orders: [], expenseTotal: 0,
      }),
      dishDemand: jasmine.createSpy().and.resolveTo({
        from: '2026-11-01', to: '2026-11-15', orderCount: 0, rankings: { carta: [], fondos: [], entradas: [] },
      }),
      catalog: jasmine.createSpy().and.resolveTo({
        items: [
          {
            ...INITIAL_CATALOG[0],
            image_url: '/local-api/images/12345678-1234-1234-1234-123456789abc.webp',
          },
        ],
        prices: DEFAULT_DAILY_PRICES,
      }),
      updateCatalogItem: jasmine.createSpy().and.callFake(async (item) => item),
      orderModifiers: jasmine.createSpy().and.resolveTo({ modifiers: [] }),
      salonLayout: jasmine.createSpy().and.resolveTo({
        revision: 0,
        zones: [
          { id: 'salon-a', name: 'Salón A', tables: [{ id: 'table-1', label: 'M1' }, { id: 'table-3', label: 'M3' }] },
          { id: 'salon-b', name: 'Salón B', tables: [{ id: 'table-4', label: 'M4' }] },
        ],
      }),
      saveSalonLayout: jasmine.createSpy().and.callFake(async (layout) => ({ ...layout, revision: 1 })),
    };
    const neon = jasmine.createSpyObj('Neon', ['restoreAdminSession', 'loadItems', 'updateItem']);
    TestBed.configureTestingModule({
      imports: [OperationsPanel],
      providers: [
        { provide: LocalOperationsApi, useValue: local },
        { provide: CatalogApiService, useValue: neon },
      ],
    });
    return { local, neon };
  }

  it('allows staff to change the panel theme and restores it on a new visit', async () => {
    configure('waiter');
    window.history.replaceState(null, '', '/administrar/configuracion/apariencia');

    async function openAppearance() {
      const fixture = TestBed.createComponent(OperationsPanel);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    const fixture = await openAppearance();
    const panel = fixture.nativeElement as HTMLElement;
    expect(window.location.pathname).toBe('/administrar/configuracion/preferencias');
    expect(panel.querySelector('app-operations-sound-settings')).not.toBeNull();
    const [light, dark] = panel.querySelectorAll<HTMLInputElement>('app-operations-appearance-settings input');
    expect(light.checked).toBeTrue();
    dark.click();
    fixture.detectChanges();
    expect(panel.classList.contains('dark-theme')).toBeTrue();
    expect(window.localStorage.getItem(themeKey)).toBe('dark');
    fixture.destroy();

    const nextVisit = await openAppearance();
    const reopenedPanel = nextVisit.nativeElement as HTMLElement;
    const [reopenedLight, reopenedDark] = reopenedPanel.querySelectorAll<HTMLInputElement>('app-operations-appearance-settings input');
    expect(reopenedDark.checked).toBeTrue();
    reopenedLight.click();
    nextVisit.detectChanges();
    expect(reopenedPanel.classList.contains('dark-theme')).toBeFalse();
    expect(window.localStorage.getItem(themeKey)).toBe('light');
    nextVisit.destroy();
  });

  it('shows appearance and hides sound in preferences for a cashier', async () => {
    configure('cashier');
    window.history.replaceState(null, '', '/administrar/configuracion/preferencias');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-operations-appearance-settings')).not.toBeNull();
    expect(root.querySelector('app-operations-sound-settings')).toBeNull();
    expect(root.querySelector('a[href="/administrar/configuracion/operacion"]')).toBeNull();
    fixture.destroy();
  });

  it('opens Salón directly and starts an order with the selected table', async () => {
    configure('admin');
    window.history.replaceState(null, '', '/administrar/salon');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const panel = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    expect(window.location.pathname).toBe('/administrar/salon');
    expect(root.querySelectorAll('.salon-table').length).toBe(3);
    panel.feed.orders.set([activeOrder]);
    fixture.detectChanges();
    expect(root.querySelector('.salon-table.occupied')?.textContent).toContain('#0017');
    root.querySelector<HTMLButtonElement>('[aria-label="Nuevo pedido en mesa M3"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('dialog.order-editor h2')?.textContent).toContain('Mesa M3');
    expect(panel.actions.editorTableId()).toBe('table-3');
    fixture.destroy();
  });

  it('lets a mesero take a table order and open the customer menu without administrative access', async () => {
    configure('waiter');
    window.history.replaceState(null, '', '/administrar/salon');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    await fixture.whenStable(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.topbar-account')?.textContent).toContain('Mesero');
    const menu = root.querySelector<HTMLAnchorElement>('.sidebar-bottom a');
    expect(menu?.getAttribute('href')).toBe('/');
    expect(menu?.target).toBe('_blank');
    expect(root.querySelector('a[href="/administrar/configuracion/equipo"]')).toBeNull();
    expect(root.querySelector('a[href="/administrar/caja/turno"]')).toBeNull();
    expect(root.querySelector('.salon-tools button[aria-haspopup="dialog"]')).toBeNull();
    expect(fixture.componentInstance.permissions.canOpenView('kitchen')).toBeTrue();
    expect(fixture.componentInstance.permissions.canPrepare()).toBeFalse();
    root.querySelector<HTMLButtonElement>('[aria-label="Nuevo pedido en mesa M3"]')!.click();
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(root.querySelector('dialog.order-editor h2')?.textContent).toContain('Mesa M3');
    expect(fixture.componentInstance.actions.editorTableId()).toBe('table-3');
    fixture.destroy();
  });

  it('redirects the former orders screen to Cocina and filters orders without a create button', async () => {
    configure('waiter');
    window.history.replaceState(null, '', '/administrar/pedidos');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(window.location.pathname).toBe('/administrar/cocina');
    expect(root.querySelector('a[href="/administrar/pedidos"]')).toBeNull();
    expect(root.querySelector('a[href="/administrar/pedidos/historial"]')).not.toBeNull();
    expect(Array.from(root.querySelectorAll('button')).some(button => button.textContent?.includes('+ Nuevo pedido'))).toBeFalse();
    fixture.componentInstance.feed.orders.set([
      { ...activeOrder, method: 'table' }, { ...activeOrder, id: 18, method: 'delivery' }, { ...activeOrder, id: 19, method: 'pickup' },
    ]);
    const kitchen = fixture.debugElement.query(By.directive(OperationsKitchenPage)).componentInstance as OperationsKitchenPage;
    kitchen.methodFilter.set('delivery');
    expect(kitchen.filteredOrders().map(order => order.id)).toEqual([18]);
    fixture.destroy();
  });

  it('opens the mobile navigation and retains the active route', async () => {
    configure('kitchen');
    window.history.replaceState(null, '', '/administrar#cocina');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.navigation-trigger')!.click();
    const dialog = root.querySelector<HTMLDialogElement>('.mobile-navigation')!;
    expect(dialog.matches(':modal')).toBeTrue();
    expect(dialog.querySelector('[aria-current="page"]')?.getAttribute('href')).toBe('/administrar/cocina');
    expect(dialog.querySelector('[href="/administrar/configuracion/equipo"]')).toBeNull();
    dialog.querySelector<HTMLButtonElement>('[aria-label="Cerrar menú"]')!.click();
    expect(dialog.open).toBeFalse();
    fixture.destroy();
  });

  it('hides the desktop sidebar and gives the workspace its column back', async () => {
    configure('kitchen');
    window.history.replaceState(null, '', '/administrar/cocina');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const toggle = root.querySelector<HTMLButtonElement>('.desktop-navigation-toggle')!;
    const sidebar = root.querySelector<HTMLElement>('#operations-sidebar')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(sidebar.hidden).toBeFalse();

    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:-10000px;width:1366px;height:900px;border:0';
    document.body.appendChild(frame);
    try {
      const doc = frame.contentDocument!;
      const styles = doc.createElement('style');
      styles.textContent = Array.from(document.styleSheets)
        .flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText)).join('\n');
      doc.head.appendChild(styles);
      const before = root.cloneNode(true) as HTMLElement;
      doc.body.appendChild(before);
      const expandedWidth = before.querySelector('.ops-workspace')!.getBoundingClientRect().width;

      toggle.click(); fixture.detectChanges();
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe('Mostrar barra lateral');
      expect(sidebar.hidden).toBeTrue();
      expect(window.location.pathname).toBe('/administrar/cocina');
      const after = root.cloneNode(true) as HTMLElement;
      before.replaceWith(after);
      expect(frame.contentWindow!.getComputedStyle(after.querySelector('#operations-sidebar')!).display).toBe('none');
      expect(after.querySelector('.ops-workspace')!.getBoundingClientRect().width).toBeGreaterThan(expandedWidth);

      frame.style.width = '390px';
      const mobileStyle = frame.contentWindow!.getComputedStyle(after.querySelector('.desktop-navigation-toggle')!);
      expect(mobileStyle.display).toBe('none');
      expect(frame.contentWindow!.getComputedStyle(after.querySelector('.navigation-trigger')!).display).not.toBe('none');

      toggle.click(); fixture.detectChanges();
      expect(sidebar.hidden).toBeFalse();
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
    } finally {
      frame.remove();
      fixture.destroy();
    }
  });

  it('keeps the order detail open underneath the cancellation dialog', async () => {
    configure('admin');
    window.history.replaceState(null, '', '/administrar#pedidos');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.actions.selected.set(activeOrder);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const detail = root.querySelector<HTMLDialogElement>('dialog.order-detail')!;
    expect(detail.matches(':modal')).toBeTrue();
    detail.querySelector<HTMLButtonElement>('.detail-cancel')!.click();
    fixture.detectChanges();
    const cancellation = root.querySelector<HTMLDialogElement>('dialog.cancel-dialog')!;
    expect(cancellation.matches(':modal')).toBeTrue();
    cancellation.querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    expect(cancellation.open).toBeFalse();
    expect(detail.open).toBeTrue();
    fixture.destroy();
  });

  it('keeps the history, team and reports reachable after changing the navigation', async () => {
    const { local } = configure('admin');
    window.history.replaceState(null, '', '/administrar#pedidos');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();

    for (const [view, heading] of [
      ['history', 'Historial'], ['users', 'Equipo y permisos'], ['reports', 'Resumen general'],
      ['report-demand', 'Demanda de platos'],
    ] as const) {
      await fixture.componentInstance.selectView(view);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe(heading);
    }
    expect(local.history).toHaveBeenCalled();
    expect(local.users).toHaveBeenCalled();
    expect(local.workflow).toHaveBeenCalledWith(jasmine.stringMatching('/reports/sales'));
    expect(local.dishDemand).toHaveBeenCalled();
    fixture.destroy();
  });

  it('shows every operation section and saves the layout used by the board', async () => {
    const { local } = configure('admin');
    local.workflow.withArgs('/operations-settings', undefined).and.resolveTo({
      centers: [{ code: 'kitchen', name: 'Cocina', printer: '' }],
      routes: [], categories: [], methods: [], kitchenTiming: { ...DEFAULT_KITCHEN_TIMING, available: true },
    });
    window.history.replaceState(null, '', '/administrar/configuracion/mesas');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const salon = fixture.debugElement.query(By.directive(OperationsSalon)).componentInstance as OperationsSalon;
    const root: HTMLElement = fixture.nativeElement;
    expect(window.location.pathname).toBe('/administrar/configuracion/operacion');
    expect([...root.querySelectorAll('.operation-settings-grid .workflow-card h2')].map(heading => heading.textContent?.trim()))
      .toEqual(['Salones y mesas', 'Tiempos de cocina', 'Impresión']);
    expect(root.querySelectorAll('.operation-settings-grid table').length).toBe(3);
    const settingsLinks = root.querySelectorAll('.desktop-navigation .nav-group-links a[href^="/administrar/configuracion/"]');
    expect([...settingsLinks].map(link => link.textContent?.trim())).toEqual(['Preferencias', 'Operación', 'Medios de pago', 'Equipo y permisos']);
    root.querySelector<HTMLButtonElement>('app-operations-salon .workflow-section-heading button')!.click();
    fixture.detectChanges();
    const dialog = root.querySelector<HTMLDialogElement>('.layout-dialog')!;
    expect(dialog.matches(':modal')).toBeTrue();
    const draft = salon.draft()!;
    salon.addZone(draft);
    const zone = draft.zones[draft.zones.length - 1];
    zone.name = 'Terraza';
    salon.addTable(draft, zone);
    zone.tables[0].label = 'Ventana';
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    fixture.detectChanges();
    expect(escape.defaultPrevented).toBeTrue();
    expect(dialog.open).toBeTrue();
    expect(dialog.textContent).toContain('¿Descartar los cambios del plano?');
    salon.continueEditing();
    await salon.saveLayout(draft);
    fixture.detectChanges();

    expect(local.saveSalonLayout).toHaveBeenCalledWith(jasmine.objectContaining({ revision: 0 }));
    expect(dialog.open).toBeFalse();
    expect(root.querySelector('.layout-editor')).toBeNull();
    local.salonLayout.and.resolveTo({ ...draft, revision: 1 });
    await fixture.componentInstance.selectView('salon');
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(root.querySelector('[aria-label="Terraza"] h3')?.textContent).toBe('Ventana');
    fixture.destroy();
  });

  it('shares the local session and saves catalog edits through Laravel without a second login', async () => {
    const { local, neon } = configure('admin');
    window.history.replaceState(null, '', '/administrar#carta');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const catalog = fixture.debugElement.query(By.directive(AdminPanel))
      .componentInstance as AdminPanel;
    expect(catalog.embedded()).toBeTrue();
    expect(catalog.authenticated()).toBeTrue();
    expect(local.catalog).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('#admin-username')).toBeNull();
    expect(fixture.nativeElement.querySelector('.admin-header')).toBeNull();
    catalog.edit(catalog.rows()[0]);
    catalog.editForm!.name = 'Nombre local actualizado';
    await catalog.saveItem();
    expect(local.updateCatalogItem).toHaveBeenCalledWith(
      jasmine.objectContaining({ name: 'Nombre local actualizado' }),
    );
    expect(neon.restoreAdminSession).not.toHaveBeenCalled();
    expect(neon.loadItems).not.toHaveBeenCalled();
    expect(neon.updateItem).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('keeps the catalog editor inaccessible to kitchen accounts', async () => {
    const { local } = configure('kitchen');
    window.history.replaceState(null, '', '/administrar#carta');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    await fixture.componentInstance.selectView('catalog');
    fixture.detectChanges();
    expect(fixture.componentInstance.navigation.view()).toBe('dashboard');
    expect(window.location.pathname).toBe('/administrar/inicio');
    expect(fixture.nativeElement.querySelector('a[aria-label="Platos y bebidas"]')).toBeNull();
    expect(fixture.debugElement.query(By.directive(AdminPanel))).toBeNull();
    expect(local.catalog).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('loads a direct history link and follows browser history between modules', async () => {
    const { local } = configure('admin');
    window.history.replaceState(null, '', '/administrar/pedidos/historial');
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.navigation.view()).toBe('history');
    expect(local.history).toHaveBeenCalledTimes(1);

    const teamLink = fixture.nativeElement.querySelector('a[aria-label="Equipo y permisos"]') as HTMLAnchorElement;
    expect(teamLink.getAttribute('href')).toBe('/administrar/configuracion/equipo');
    const changed = () => new Promise<void>((resolve) =>
      window.addEventListener('popstate', () => resolve(), { once: true }),
    );
    teamLink.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.navigation.view()).toBe('users');
    expect(local.users).toHaveBeenCalledTimes(1);

    const historyRestored = changed();
    window.history.back();
    await historyRestored;
    fixture.detectChanges();
    await fixture.whenStable();
    expect(window.location.pathname).toBe('/administrar/pedidos/historial');
    expect(fixture.componentInstance.navigation.view()).toBe('history');
    expect(local.history).toHaveBeenCalledTimes(2);
    fixture.destroy();
  });

  it('rings for new orders in a hidden tab only while sound is enabled', async () => {
    const { local } = configure('admin');
    window.history.replaceState(null, '', '/administrar#historial');
    spyOnProperty(document, 'hidden', 'get').and.returnValue(true);
    const timers = spyOn(window, 'setInterval').and.returnValue(0);
    const start = jasmine.createSpy('start');
    const output = {
      gain: jasmine.createSpyObj('AudioParam', [
        'setValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime',
      ]),
      connect: jasmine.createSpy('connect'),
      disconnect: jasmine.createSpy('disconnect'),
    };
    const audio = {
      state: 'running',
      currentTime: 0,
      resume: jasmine.createSpy('resume').and.resolveTo(),
      close: jasmine.createSpy('close').and.resolveTo(),
      createGain: () => output,
      createOscillator: () => ({ frequency: { value: 0 }, connect: () => output, start, stop: () => {} }),
    };
    spyOn(window, 'AudioContext').and.returnValue(audio as unknown as AudioContext);

    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    const panel = fixture.componentInstance;
    const poll = timers.calls.allArgs().find(([, delay]) => delay === 3000)?.[0] as () => void;
    poll();
    expect(local.feed).toHaveBeenCalledTimes(1);

    await panel.audio.toggleSound();
    expect(window.localStorage.getItem(soundKey + ':1')).toBe('1');
    expect(start).toHaveBeenCalled();
    start.calls.reset();
    local.feed.and.resolveTo({
      orders: [{ id: 7, number: '0007', status: 'pending' }],
      summary: { todayCount: 1, todayTotalCents: 1200 },
    });
    poll();
    await fixture.whenStable();
    expect(start).toHaveBeenCalled();
    expect(panel.notices.notice()).toContain('#0007');

    start.calls.reset();
    poll();
    await fixture.whenStable();
    expect(start).not.toHaveBeenCalled();
    await panel.audio.toggleSound();
    expect(window.localStorage.getItem(soundKey + ':1')).toBe('0');
    poll();
    expect(local.feed).toHaveBeenCalledTimes(3);
    fixture.destroy();
  });

  it('restores the sound preference without waiting for browser playback permission', async () => {
    configure('admin');
    window.history.replaceState(null, '', '/administrar#cocina');
    window.sessionStorage.setItem(soundKey, '1');
    let allowAudio = false;
    const audio = {
      state: 'suspended',
      resume: jasmine.createSpy('resume').and.callFake(() => {
        if (!allowAudio) return new Promise<void>(() => {});
        audio.state = 'running';
        return Promise.resolve();
      }),
      close: jasmine.createSpy('close').and.resolveTo(),
    };
    spyOn(window, 'AudioContext').and.returnValue(audio as unknown as AudioContext);

    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    const panel = fixture.componentInstance;
    expect(panel.session.loading()).toBeFalse();
    expect(panel.audio.sound()).toBeTrue();
    expect(panel.audio.soundReady()).toBeFalse();

    allowAudio = true;
    window.dispatchEvent(new MouseEvent('click'));
    await fixture.whenStable();
    expect(panel.audio.soundReady()).toBeTrue();
    expect(window.localStorage.getItem(soundKey + ':1')).toBe('1');
    expect(window.sessionStorage.getItem(soundKey)).toBeNull();
    fixture.destroy();
  });

  it('retains enabled and disabled sound across logout, login and reload for each user', async () => {
    const { local } = configure('admin');
    const originalUser = local.user();
    let nextUser = originalUser;
    Object.assign(local, {
      logout: jasmine.createSpy('logout').and.callFake(async () => local.user.set(null!)),
      login: jasmine.createSpy('login').and.callFake(async () => local.user.set(nextUser)),
    });
    const audio = {
      state: 'suspended', resume: jasmine.createSpy('resume').and.resolveTo(),
      close: jasmine.createSpy('close').and.resolveTo(),
    };
    spyOn(window, 'AudioContext').and.returnValue(audio as unknown as AudioContext);
    window.history.replaceState(null, '', '/administrar/configuracion/sonido');
    let fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges(); await fixture.whenStable();
    let panel = fixture.componentInstance;
    const credentials = { username: 'prueba', password: 'password', name: '', confirmation: '' };

    await panel.audio.toggleSound();
    expect(panel.audio.sound()).toBeTrue();
    await panel.signOut();
    expect(panel.audio.sound()).toBeFalse();
    expect(window.localStorage.getItem(soundKey + ':1')).toBe('1');
    await panel.signIn(credentials);
    expect(panel.audio.sound()).toBeTrue();
    expect(panel.audio.soundReady()).toBeFalse();

    await panel.audio.toggleSound();
    expect(window.localStorage.getItem(soundKey + ':1')).toBe('0');
    await panel.signOut(); await panel.signIn(credentials);
    expect(panel.audio.sound()).toBeFalse();
    fixture.destroy();
    fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges(); await fixture.whenStable();
    panel = fixture.componentInstance;
    expect(panel.audio.sound()).toBeFalse();

    await panel.signOut();
    nextUser = { ...originalUser, id: 2 };
    await panel.signIn(credentials);
    expect(panel.audio.sound()).toBeFalse();
    await panel.audio.toggleSound();
    expect(window.localStorage.getItem(soundKey + ':2')).toBe('1');
    await panel.signOut(); nextUser = originalUser; await panel.signIn(credentials);
    expect(panel.audio.sound()).toBeFalse();
    await panel.signOut(); nextUser = { ...originalUser, id: 2 }; await panel.signIn(credentials);
    expect(panel.audio.sound()).toBeTrue();
    fixture.destroy();
    fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.componentInstance.audio.sound()).toBeTrue();
    fixture.destroy();
  });
  it('requires a final review before cancelling an order', async () => {
    const { local } = configure('admin');
    const changeStatus = jasmine.createSpy('changeStatus').and.resolveTo({ order: { ...activeOrder, status: 'cancelled' } });
    Object.assign(local, { changeStatus });
    const fixture = TestBed.createComponent(OperationsPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const panel = fixture.componentInstance;
    panel.actions.requestCancellation(activeOrder);
    fixture.detectChanges();
    const cancellation = fixture.debugElement.query(By.directive(OperationsOrderCancellation)).componentInstance as OperationsOrderCancellation;
    cancellation.cancellationReason = 'Solicitado por el cliente';
    fixture.detectChanges();
    const confirm = () => fixture.nativeElement.querySelector('dialog.cancel-dialog button[type="submit"]') as HTMLButtonElement;
    confirm().click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(changeStatus).not.toHaveBeenCalled();
    expect(confirm().textContent).toContain('Confirmar cancelación');
    confirm().click();
    await fixture.whenStable();
    expect(changeStatus).toHaveBeenCalledTimes(1);
    expect(changeStatus).toHaveBeenCalledWith(activeOrder, 'cancelled', 'Solicitado por el cliente');
    fixture.destroy();
  });

});
