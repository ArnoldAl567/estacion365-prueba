import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ORDER_STATUSES, OrderStatus, StaffOrder, staffOrderMethod } from '../../../models/operations.models';
import { OperationsKitchen } from './board/operations-kitchen';
import { OperationsFeed } from '../orders/operations-feed';
import { OperationsOrderActions } from '../orders/operations-order-actions';
import { OperationsPermissions } from '../navigation/operations-permissions';
@Component({ selector: 'app-operations-kitchen-page', imports: [CurrencyPipe, FormsModule, OperationsKitchen], templateUrl: './operations-kitchen-page.html', styleUrl: './operations-kitchen-page.scss' })
export class OperationsKitchenPage {
  readonly feed = inject(OperationsFeed);
  readonly actions = inject(OperationsOrderActions);
  readonly permissions = inject(OperationsPermissions);
  readonly statuses = ORDER_STATUSES;
  readonly lanes = ORDER_STATUSES.slice(0, 3);
  readonly search = signal('');
  readonly statusFilter = signal<'all' | OrderStatus>('all');
  readonly methodFilter = signal<'all' | StaffOrder['method']>('all');
  readonly counts = computed(() => Object.fromEntries(this.statuses.map(status => [status.id, this.feed.orders().filter(order => order.status === status.id).length])) as Record<OrderStatus, number>);
  readonly filteredOrders = computed(() => {
    const search = this.search().trim().toLocaleLowerCase('es-PE');
    return this.feed.orders().filter((order) => (this.statusFilter() === 'all' || order.status === this.statusFilter()) &&
      (this.methodFilter() === 'all' || order.method === this.methodFilter()) &&
      (!search ||
        `${order.number} ${order.customerName} ${order.customerPhone} ${staffOrderMethod(order)}`
          .toLocaleLowerCase('es-PE')
          .includes(search)));
  });
  selectStatus(status: 'all' | OrderStatus): void {
    this.statusFilter.set(status);
  }

  clearFilters(): void {
    this.methodFilter.set('all');
    this.statusFilter.set('all');
    this.search.set('');
  }
}
