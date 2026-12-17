import { computed, inject, Injectable } from '@angular/core';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { STAFF_ROLES } from '../../../models/operations.models';
import { OPERATIONS_PAGES, OperationsPageId, OperationsView } from './operations-navigation';
@Injectable()
export class OperationsPermissions {
  private readonly api = inject(LocalOperationsApi);
  readonly isAdmin = computed(() => this.api.user()?.role === 'admin');
  readonly canTakeOrders = computed(() => this.isAdmin() || this.api.user()?.role === 'waiter');
  readonly canViewOrders = computed(() => this.canOpenView('kitchen'));
  readonly canPrepare = computed(() => this.isAdmin() || this.api.user()?.role === 'kitchen');
  readonly canConfigureSound = computed(() => {
    const role = this.api.user()?.role;
    return role === 'admin' || role === 'waiter' || role === 'kitchen';
  });
  readonly currentRole = computed(() => {
    const role = this.api.user()?.role;
    return role ? STAFF_ROLES[role] : '';
  });
  canOpenPage(page: OperationsPageId): boolean {
    if (page === 'cash-templates')
      return this.isAdmin();
    return this.canOpenView(OPERATIONS_PAGES.find((entry) => entry.id === page)!.view);
  }
  canOpenView(view: OperationsView): boolean {
    if (view === 'dashboard' || view === 'preferences')
      return !!this.api.user();
    if (this.isAdmin())
      return true;
    const role = this.api.user()?.role;
    if (role === 'waiter')
      return view === 'salon' || view === 'kitchen' || view === 'history';
    if (role === 'kitchen')
      return view === 'history' || view === 'kitchen';
    return role === 'cashier' && view === 'cash' || role === 'stock' && view === 'inventory';
  }
}
