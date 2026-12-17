import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { StaffRole } from '../../../models/operations.models';
import { OperationsPageId } from './operations-navigation';
import { OperationsPermissions } from './operations-permissions';
import { OperationsNavigationState } from './operations-navigation-state';

describe('Operations permissions and navigation', () => {
  let originalUrl: string;
  const user = signal<{ id: number; role: StaffRole } | null>(null);
  beforeEach(() => {
    originalUrl = window.location.href;
    user.set(null);
    TestBed.configureTestingModule({ providers: [OperationsPermissions, OperationsNavigationState,
      { provide: LocalOperationsApi, useValue: { user } }] });
  });
  afterEach(() => window.history.replaceState(null, '', originalUrl));

  it('preserves each role’s allowed areas and administrative restrictions', () => {
    const permissions = TestBed.inject(OperationsPermissions);
    const cases: [StaffRole, OperationsPageId[], OperationsPageId[]][] = [
      ['waiter', ['salon', 'kitchen', 'history'], ['users', 'cash', 'inventory', 'catalog']],
      ['kitchen', ['kitchen', 'history'], ['salon', 'cash', 'users']],
      ['cashier', ['cash', 'cash-orders', 'cash-history'], ['cash-templates', 'inventory']],
      ['stock', ['inventory', 'inventory-purchases', 'inventory-incidents'], ['cash', 'users', 'catalog']],
      ['admin', ['salon', 'kitchen', 'users', 'cash-templates'], []],
    ];
    expect(permissions.canOpenPage('dashboard')).toBeFalse();
    expect(permissions.canOpenPage('settings-preferences')).toBeFalse();
    for (const [role, allowed, denied] of cases) {
      user.set({ id: 1, role });
      for (const page of allowed) expect(permissions.canOpenPage(page)).withContext(role + ' / ' + page).toBeTrue();
      for (const page of denied) expect(permissions.canOpenPage(page)).withContext(role + ' / ' + page).toBeFalse();
      expect(permissions.canOpenPage('settings-preferences')).withContext(role).toBeTrue();
      expect(permissions.canConfigureSound()).withContext(role).toBe(['admin', 'waiter', 'kitchen'].includes(role));
      for (const page of ['settings-operation', 'settings-methods', 'users'] as const) {
        expect(permissions.canOpenPage(page)).withContext(role + ' / ' + page).toBe(role === 'admin');
      }
    }
  });

  it('opens the grouped settings from previous bookmarks while enforcing their access', () => {
    const navigation = TestBed.inject(OperationsNavigationState);
    user.set({ id: 1, role: 'admin' });
    for (const [oldPath, newPath] of [
      ['apariencia', 'preferencias'], ['sonido', 'preferencias'],
      ['mesas', 'operacion'], ['centros', 'operacion'], ['impresion', 'operacion'],
    ]) {
      window.history.replaceState(null, '', '/administrar/configuracion/' + oldPath);
      navigation.syncViewFromUrl();
      expect(window.location.pathname).toBe('/administrar/configuracion/' + newPath);
    }
    user.set({ id: 2, role: 'kitchen' });
    window.history.replaceState(null, '', '/administrar/configuracion/mesas');
    navigation.syncViewFromUrl();
    expect(navigation.page()).toBe('dashboard');
  });

  it('normalizes old links and prevents opening a restricted page directly', () => {
    const navigation = TestBed.inject(OperationsNavigationState);
    user.set({ id: 1, role: 'waiter' });
    window.history.replaceState(null, '', '/administrar/pedidos');
    navigation.syncViewFromUrl();
    expect(navigation.page()).toBe('kitchen');
    expect(window.location.pathname).toBe('/administrar/cocina');
    expect(navigation.selectView('users')).toBeFalse();
    expect(navigation.page()).toBe('kitchen');
    window.history.replaceState(null, '', '/administrar/configuracion/equipo');
    navigation.syncViewFromUrl();
    expect(navigation.page()).toBe('dashboard');
    expect(window.location.pathname).toBe('/administrar/inicio');
  });
});
