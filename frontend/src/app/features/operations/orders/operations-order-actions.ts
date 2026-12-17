import { DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { LocalOperationsApi, OperationsError } from '../../../services/local-operations-api.service';
import { ORDER_STATUSES, isActiveOrderStatus, OrderStatus, ProductionTicket, StaffOrder } from '../../../models/operations.models';
import { OperationsFeed } from './operations-feed';
import { OperationsPermissions } from '../navigation/operations-permissions';
import { OperationsSound } from '../settings/sound/operations-sound';
import { OperationsNotices } from '../shared/operations-notices';
import { operationsErrorMessage } from '../shared/operations-errors';
@Injectable()
export class OperationsOrderActions {
  private readonly api = inject(LocalOperationsApi);
  private readonly feed = inject(OperationsFeed);
  private readonly permissions = inject(OperationsPermissions);
  private readonly soundService = inject(OperationsSound);
  private readonly notices = inject(OperationsNotices);
  readonly statuses = ORDER_STATUSES;
  readonly error = signal('');
  readonly selected = signal<StaffOrder | null>(null);
  readonly editor = signal<StaffOrder | 'new' | null>(null);
  readonly editorTable = signal<string | null>(null);
  readonly editorTableId = signal<string | null>(null);
  readonly changing = signal(new Set<number>());
  readonly cancellation = signal<StaffOrder | null>(null);
  readonly cancellationError = signal('');
  readonly editorMethod = signal<StaffOrder['method']>('pickup');
  private detailRequest = 0;
  private destroyed = false;
  private sessionEpoch = 0;
  constructor() {
    inject(DestroyRef).onDestroy(() => { this.destroyed = true; this.detailRequest++; });
    effect(() => { const orders = this.feed.orders(); untracked(() => this.refreshSelected(orders)); });
  }
  private refreshSelected(orders: StaffOrder[]): void {
    const selected = this.selected();
    if (!selected || !isActiveOrderStatus(selected.status) || this.changing().has(selected.id))
      return;
    const current = orders.find(order => order.id === selected.id);
    if (!current || current.status !== selected.status || current.updatedAt !== selected.updatedAt || current.paidAt !== selected.paidAt || current.revision !== selected.revision || current.tickets?.some(ticket => !selected.tickets?.some(known => known.center === ticket.center && known.status === ticket.status)))
      void this.openDetails(current ?? selected);
  }
  closeDialogs(): void {
    this.detailRequest++;
    this.selected.set(null);
    this.editor.set(null);
    this.cancellation.set(null);
    this.error.set('');
    this.cancellationError.set('');
  }
  reset(): void {
    this.sessionEpoch++;
    this.changing.set(new Set());
    this.closeDialogs();
  }
  private currentSession(epoch: number, userId: number | undefined): boolean {
    return !this.destroyed && epoch === this.sessionEpoch && !!userId && this.api.user()?.id === userId;
  }
  openEditor(order: StaffOrder | 'new', table: string | null = null, tableId: string | null = null, method: StaffOrder['method'] = 'pickup'): void {
    if (!this.permissions.canTakeOrders())
      return;
    this.editorTable.set(table);
    this.editorTableId.set(tableId);
    this.editorMethod.set(method);
    this.editor.set(order);
  }
  async orderSaved(order: StaffOrder): Promise<void> { this.editor.set(null); this.notices.show('Pedido #' + order.number + ' guardado.'); await this.feed.refresh(); }
  statusLabel(status: OrderStatus): string {
    return this.statuses.find((option) => option.id === status)?.label ?? status;
  }
  async advance(order: StaffOrder): Promise<void> {
    const next = this.statuses.find((status) => status.id === order.status)?.next;
    if (next && (next === 'delivered' || this.permissions.canPrepare()))
      await this.updateStatus(order, next);
  }
  async advanceTicket({ order, ticket }: {
    order: StaffOrder;
    ticket: ProductionTicket;
  }): Promise<void> {
    if (!this.permissions.canPrepare() || this.changing().has(order.id))
      return;
    const epoch = this.sessionEpoch;
    const userId = this.api.user()?.id;
    this.changing.update((ids) => new Set([...ids, order.id]));
    this.error.set('');
    try {
      await this.api.advanceTicket(order, ticket.center, ticket.status);
      if (!this.currentSession(epoch, userId))
        return;
      this.feed.invalidate();
      const state = ticket.status === 'pending' ? 'Preparando' : 'Listo';
      this.notices.show(`Pedido #${order.number} · ${ticket.name} · ${state}.`);
      void this.soundService.playSound('status');
    }
    catch (error) {
      if (this.currentSession(epoch, userId))
        this.error.set(operationsErrorMessage(error));
    }
    finally {
      if (this.currentSession(epoch, userId)) {
        await this.feed.refresh();
        if (!this.currentSession(epoch, userId)) return;
        if (this.selected()?.id === order.id)
          await this.openDetails(order);
        this.changing.update((ids) => new Set([...ids].filter((id) => id !== order.id)));
      }
    }
  }
  requestCancellation(order: StaffOrder): void {
    if (this.cancellation() || !isActiveOrderStatus(order.status) || this.changing().has(order.id))
      return;
    this.cancellationError.set('');
    this.cancellation.set(order);
  }
  async cancel(reason: string): Promise<void> {
    const order = this.cancellation();
    if (!order || !reason.trim())
      return;
    await this.updateStatus(order, 'cancelled', reason.trim());
  }
  private async updateStatus(order: StaffOrder, next: OrderStatus, reason?: string): Promise<void> {
    if (this.changing().has(order.id))
      return;
    const epoch = this.sessionEpoch;
    const userId = this.api.user()?.id;
    this.changing.update(ids => new Set([...ids, order.id]));
    this.error.set('');
    this.cancellationError.set('');
    try {
      const result = await this.api.changeStatus(order, next, reason);
      if (!this.currentSession(epoch, userId))
        return;
      if (next === 'cancelled') {
        this.feed.invalidate();
        this.feed.orders.update(orders => orders.filter(current => current.id !== order.id));
        this.cancellation.set(null);
      }
      if (this.selected()?.id === order.id)
        this.selected.set(result.order);
      this.notices.show('Pedido #' + order.number + ' · ' + this.statusLabel(next) + '.');
      void this.soundService.playSound('status');
      await this.feed.refresh();
      if (!this.currentSession(epoch, userId)) return;
      if (this.selected()?.id === order.id)
        await this.openDetails(result.order);
    }
    catch (error) {
      if (!this.currentSession(epoch, userId))
        return;
      await this.feed.refresh();
      if (next === 'cancelled' && this.cancellation() && !(error instanceof OperationsError && error.status === 409))
        this.cancellationError.set(operationsErrorMessage(error));
      else {
        this.cancellation.set(null);
        this.error.set(operationsErrorMessage(error));
      }
    }
    finally {
      if (this.currentSession(epoch, userId))
        this.changing.update(ids => new Set([...ids].filter(id => id !== order.id)));
    }
  }
  async openDetails(order: StaffOrder): Promise<void> {
    const request = ++this.detailRequest;
    this.selected.set(order);
    try {
      const result = await this.api.detail(order.id);
      if (!this.destroyed && request === this.detailRequest && this.selected()?.id === order.id)
        this.selected.set(result.order);
    }
    catch (error) {
      if (!this.destroyed && request === this.detailRequest)
        this.error.set(operationsErrorMessage(error));
    }
  }
}
