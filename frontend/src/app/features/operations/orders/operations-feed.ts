import { DestroyRef, inject, Injectable, NgZone, signal } from '@angular/core';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { StaffOrder } from '../../../models/operations.models';
import { DEFAULT_KITCHEN_TIMING } from '../kitchen/kitchen-timing.models';
import { KitchenDelayAlerts } from '../kitchen/kitchen-delay-alerts';
import { OperationsPermissions } from '../navigation/operations-permissions';
import { OperationsSound } from '../settings/sound/operations-sound';
import { OperationsNotices } from '../shared/operations-notices';
import { operationsErrorMessage } from '../shared/operations-errors';
@Injectable()
export class OperationsFeed {
  private readonly api = inject(LocalOperationsApi);
  private readonly permissions = inject(OperationsPermissions);
  private readonly soundService = inject(OperationsSound);
  private readonly notices = inject(OperationsNotices);
  private readonly zone = inject(NgZone);
  readonly orders = signal<StaffOrder[]>([]);
  readonly kitchenTiming = signal(DEFAULT_KITCHEN_TIMING);
  private readonly delayAlerts = inject(KitchenDelayAlerts);
  private serverClockOffset = 0;
  readonly summary = signal({ todayCount: 0, todayTotalCents: 0 });
  readonly online = signal(false);
  readonly connectionError = signal('');
  readonly now = signal(Date.now());
  private pollTimer?: number;
  private clockTimer?: number;
  private refreshing = false;
  private feedRevision = 0;
  private knownOrders = new Set<number>();
  private initialFeed = true;
  private requestId = 0;
  private destroyed = false;
  private started = false;
  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.requestId++;
      window.clearInterval(this.pollTimer);
      window.clearInterval(this.clockTimer);
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    });
  }
  private readonly visibilityHandler = () => {
    if (!document.hidden && this.api.user()) {
      this.now.set(Date.now() + this.serverClockOffset);
      void this.refresh();
    }
  };
  start(): void {
    if (this.started || this.destroyed)
      return;
    this.started = true;
    this.zone.runOutsideAngular(() => {
      this.pollTimer = window.setInterval(() => {
        if (this.api.user() && (!document.hidden || this.soundService.sound()))
          void this.zone.run(() => this.refresh());
      }, 3000);
      this.clockTimer = window.setInterval(() => {
        if (!document.hidden && this.api.user())
          this.zone.run(() => { this.now.set(Date.now() + this.serverClockOffset); this.checkKitchenDelays(); });
      }, 1000);
    });
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }
  reset(): void {
    this.requestId++;
    this.feedRevision++;
    this.refreshing = false;
    this.initialFeed = true;
    this.knownOrders.clear();
    this.serverClockOffset = 0;
    this.orders.set([]);
    this.summary.set({ todayCount: 0, todayTotalCents: 0 });
    this.kitchenTiming.set(DEFAULT_KITCHEN_TIMING);
    this.online.set(false);
    this.connectionError.set('');
  }
  invalidate(): void { this.feedRevision++; }
  async refresh(): Promise<void> {
    if (this.refreshing || this.destroyed || !this.api.user() || !this.permissions.canViewOrders())
      return;
    this.refreshing = true;
    const userId = this.api.user()!.id;
    const revision = this.feedRevision;
    const request = ++this.requestId;
    const current = () => !this.destroyed && this.api.user()?.id === userId && request === this.requestId && revision === this.feedRevision;
    try {
      const feed = await this.api.feed();
      if (!current())
        return;
      const arrivals = feed.orders.filter(order => !this.knownOrders.has(order.id) && order.status === 'pending');
      if (!this.initialFeed && arrivals.length) {
        this.notices.show(arrivals.length === 1 ? 'Nuevo pedido #' + arrivals[0].number + ' recibido.' : arrivals.length + ' nuevos pedidos recibidos.');
        void this.soundService.playSound();
      }
      feed.orders.forEach(order => this.knownOrders.add(order.id));
      this.initialFeed = false;
      this.orders.set(feed.orders);
      this.summary.set(feed.summary);
      if (feed.kitchenTiming)
        this.kitchenTiming.set(feed.kitchenTiming);
      if (feed.serverNow && Number.isFinite(Date.parse(feed.serverNow)))
        this.serverClockOffset = Date.parse(feed.serverNow) - Date.now();
      this.now.set(Date.now() + this.serverClockOffset);
      this.online.set(true);
      this.connectionError.set('');
      this.checkKitchenDelays();
    }
    catch (error) {
      if (current()) {
        this.online.set(false);
        this.connectionError.set(operationsErrorMessage(error));
      }
    }
    finally {
      if (request === this.requestId)
        this.refreshing = false;
    }
  }
  private checkKitchenDelays(): void {
    const user = this.api.user();
    if (!user || !this.permissions.canViewOrders() || !this.online() || !this.soundService.sound() || !this.soundService.soundReady())
      return;
    const overdue = this.delayAlerts.collect(user.id, this.orders(), this.kitchenTiming(), this.now());
    if (!overdue.length)
      return;
    this.notices.show(overdue.length === 1 ? `La comanda #${overdue[0].number} superó el tiempo de su estado.` : `${overdue.length} comandas superaron el tiempo de su estado.`);
    void this.soundService.playSound('delay');
  }
}
