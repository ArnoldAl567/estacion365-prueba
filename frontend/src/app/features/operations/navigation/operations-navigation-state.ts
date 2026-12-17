import { computed, inject, Injectable, signal } from '@angular/core';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { OPERATIONS_NAV, OPERATIONS_PAGES, OperationsPageId, operationsPageUrl, resolveOperationsPage } from './operations-navigation';
import { OperationsPermissions } from './operations-permissions';
@Injectable()
export class OperationsNavigationState {
  private readonly api = inject(LocalOperationsApi);
  private readonly permissions = inject(OperationsPermissions);
  readonly page = signal<OperationsPageId>('dashboard');
  readonly activePage = computed(() => OPERATIONS_PAGES.find((entry) => entry.id === this.page())!);
  readonly view = computed(() => this.activePage().view);
  readonly activeGroup = computed(() => OPERATIONS_NAV.find((group) => group.pages.some((page) => page.id === this.page()))?.label ?? '');
  readonly viewUrl = operationsPageUrl;
  readonly pageTitle = computed(() => ['inventory-categories', 'inventory-units'].includes(this.page()) ? 'Insumos' : this.activePage().label);
  readonly expandedGroups = signal<string[]>([]);
  readonly visibleNav = computed(() => OPERATIONS_NAV.map((group) => ({
    ...group,
    entries: group.pages.filter((entry) => this.permissions.canOpenPage(entry.id) && entry.id !== 'inventory-categories' && entry.id !== 'inventory-units'),
  })).filter((group) => group.entries.length));
  isNavPageActive(id: OperationsPageId): boolean {
    return this.page() === id || id === 'inventory' && ['inventory-categories', 'inventory-units'].includes(this.page());
  }
  toggleNavGroup(label: string): void {
    this.expandedGroups.update((groups) => groups.includes(label)
      ? groups.filter((group) => group !== label)
      : [...groups, label]);
  }
  syncViewFromUrl(): boolean {
    if (!this.api.user())
      return false;
    const { pathname, hash } = window.location;
    const requested = resolveOperationsPage(pathname, hash)?.id;
    const page = requested && this.permissions.canOpenPage(requested) ? requested : 'dashboard';
    const url = this.viewUrl(page);
    if (pathname + hash !== url)
      window.history.replaceState(null, '', url);
    return this.showPage(page);
  }
  selectView(page: OperationsPageId): boolean {
    if (!this.api.user() || !this.permissions.canOpenPage(page))
      return false;
    const url = this.viewUrl(page);
    if (window.location.pathname + window.location.hash !== url)
      window.history.pushState(null, '', url);
    return this.showPage(page);
  }
  private showPage(page: OperationsPageId): boolean {
    this.page.set(page);
    const group = this.activeGroup();
    this.expandedGroups.update(groups => groups.includes(group) ? groups : [...groups, group]);
    return true;
  }
  reset(): void { this.page.set('dashboard'); this.expandedGroups.set([]); }
}
