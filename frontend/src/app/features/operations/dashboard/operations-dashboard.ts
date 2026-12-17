import { CurrencyPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, NgZone, OnDestroy, OnInit, output, signal } from '@angular/core';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { OperationsPageId } from '../navigation/operations-navigation';
import { OperationTimestampPipe } from '../../../pipes/operation-timestamp.pipe';

export interface DashboardData {
  day: string; generatedAt: string;
  attention?: { todayOrders: number; pending: number; preparing: number; ready: number; delayed: number };
  tables?: { available: number; occupied: number; unassigned: number };
  money?: { collectedCents: number; unpaidCents: number; unpaidOrders: number };
  dailyCollections?: { day: string; amountCents: number }[];
  cash?: { name: string; openedAt: string; openingCents: number; collectedCents: number; payments: { method: string; method_name: string; amount_cents: number }[] } | null;
  inventory?: { lowCount: number; pendingIncidents: number; lowItems: { name: string; stock_milli: number; minimum_milli: number; symbol: string }[] };
  topDishes?: { range: string; items: { name: string; quantity: number }[] };
}

@Component({
  selector: 'app-operations-dashboard', imports: [CurrencyPipe, OperationTimestampPipe, NgTemplateOutlet],
  templateUrl: './operations-dashboard.html', styleUrl: './operations-dashboard.scss',
})
export class OperationsDashboard implements OnInit, OnDestroy {
  private readonly api = inject(LocalOperationsApi);
  private readonly zone = inject(NgZone);
  readonly navigateTo = output<OperationsPageId>();
  readonly data = signal<DashboardData | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly range = signal<'today' | 'week'>('today');
  private timer?: number;
  private alive = true;
  readonly alerts = computed(() => {
    const data = this.data();
    const alerts: { level: 'urgent' | 'warning' | 'info'; title: string; text: string; page: OperationsPageId; action: string }[] = [];
    if (data?.attention?.delayed) alerts.push({ level: 'urgent', title: 'Pedidos con demora', text: `${data.attention.delayed} ${data.attention.delayed === 1 ? 'pedido superó' : 'pedidos superaron'} el tiempo configurado para su estado en Cocina.`, page: 'kitchen', action: 'Revisar Cocina' });
    if (data?.money && !data.cash) alerts.push({ level: data.money.unpaidOrders ? 'urgent' : 'warning', title: 'Caja sin turno abierto', text: 'Abre un turno para poder registrar los cobros.', page: 'cash', action: 'Ir a Caja' });
    if (data?.tables?.unassigned) alerts.push({ level: 'warning', title: 'Mesas fuera del plano', text: `${data.tables.unassigned} mesas con pedidos abiertos no figuran en el plano.`, page: 'salon', action: 'Ver Salón' });
    if (data?.inventory?.lowCount) alerts.push({ level: 'warning', title: 'Reposición de insumos', text: `${data.inventory.lowCount} insumos están en el mínimo o por debajo.`, page: 'inventory', action: 'Ver insumos' });
    if (data?.inventory?.pendingIncidents) alerts.push({ level: 'warning', title: 'Incidencias por revisar', text: `${data.inventory.pendingIncidents} desvíos o mermas pendientes de revisión.`, page: 'inventory-incidents', action: 'Revisar' });
    if (data?.attention?.ready) alerts.push({ level: 'info', title: 'Platos listos para entregar', text: `${data.attention.ready} pedidos listos esperan su entrega.`, page: 'kitchen', action: 'Ver pedidos' });
    if (data?.money?.unpaidOrders) alerts.push({ level: 'info', title: 'Cuentas por cobrar', text: `${data.money.unpaidOrders} pedidos pendientes de cobro.`, page: 'cash-orders', action: 'Ver cuentas' });
    return alerts;
  });
  readonly orderTotal = computed(() => { const a = this.data()?.attention; return a ? a.pending + a.preparing + a.ready : 0; });
  readonly orderChart = computed(() => {
    const a = this.data()?.attention;
    const total = this.orderTotal();
    if (!a || !total) return '#e6ecef';
    const pending = a.pending / total * 100;
    const preparing = pending + a.preparing / total * 100;
    return `conic-gradient(#e89926 0% ${pending}%, #438ad6 ${pending}% ${preparing}%, #229b73 ${preparing}% 100%)`;
  });
  readonly collectionBars = computed(() => {
    const days = this.data()?.dailyCollections ?? [];
    const max = Math.max(0, ...days.map(day => day.amountCents));
    return days.map(day => ({ ...day, label: day.day.slice(8) + '/' + day.day.slice(5, 7), percent: max ? day.amountCents / max * 100 : 0 }));
  });
  readonly weekCollected = computed(() => this.collectionBars().reduce((sum, day) => sum + day.amountCents, 0));
  readonly dishMax = computed(() => Math.max(1, ...(this.data()?.topDishes?.items ?? []).map(dish => dish.quantity)));

  ngOnInit(): void {
    void this.load();
    this.zone.runOutsideAngular(() => {
      this.timer = window.setInterval(() => { if (!document.hidden) this.zone.run(() => void this.load()); }, 15000);
    });
  }
  ngOnDestroy(): void { this.alive = false; window.clearInterval(this.timer); }
  async load(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    try {
      const data = await this.api.workflow<DashboardData>('/dashboard?range=' + this.range());
      if (this.alive) { this.data.set(data); this.error.set(''); }
    } catch (error) {
      if (this.alive) {
        this.error.set(error instanceof Error ? error.message : 'No se pudo cargar el resumen.');
        this.range.set(this.data()?.topDishes?.range === 'week' ? 'week' : 'today');
      }
    } finally { if (this.alive) this.loading.set(false); }
  }
  changeRange(range: 'today' | 'week'): void {
    if (this.loading()) return;
    this.range.set(range); void this.load();
  }
}
