import { Injectable } from '@angular/core';
import { KitchenTiming } from './kitchen-timing.models';
import { ProductionTicket, StaffOrder } from '../../../models/operations.models';

export function kitchenStateTime(order: StaffOrder, ticket: ProductionTicket, timing: KitchenTiming, now: number) {
  const state = ticket.status;
  const configured = state === 'pending' || state === 'preparing' || state === 'ready' ? timing.limits[state] : null;
  const estimate = ticket.preparationMinutes;
  const limit = state === 'preparing' && configured && typeof estimate === 'number' && Number.isInteger(estimate) && estimate > 0
    ? { ...configured, minutes: estimate } : configured;
  const start = state === 'pending' ? order.createdAt : state === 'preparing' ? ticket.startedAt : state === 'ready' ? ticket.readyAt : null;
  const timestamp = start ? Date.parse(start) : NaN;
  const seconds = Number.isFinite(timestamp) ? Math.max(0, Math.floor((now - timestamp) / 1000)) : null;
  return { seconds, limit, overdue: !!limit?.enabled && seconds !== null && seconds >= limit.minutes * 60, key: `${order.id}:${state}:${start}` };
}

@Injectable({ providedIn: 'root' })
export class KitchenDelayAlerts {
  private userId?: number;
  private seen = new Set<string>();
  collect(userId: number, orders: StaffOrder[], timing: KitchenTiming, now: number): StaffOrder[] {
    const storageKey = 'estacion-kitchen-alerts:' + userId;
    if (this.userId !== userId) {
      this.userId = userId;
      this.seen.clear();
      try { const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]'); if (Array.isArray(stored)) this.seen = new Set(stored.filter(key => typeof key === 'string').slice(-2000)); } catch { /* Continue in memory. */ }
    }
    const fresh: StaffOrder[] = [];
    for (const order of orders) {
      if (order.status === 'delivered' || order.status === 'cancelled') continue;
      const ticket = order.tickets?.find(ticket => ticket.center === 'kitchen');
      if (!ticket) continue;
      const time = kitchenStateTime(order, ticket, timing, now);
      if (!time.overdue || !time.limit?.sound || this.seen.has(time.key)) continue;
      this.seen.add(time.key); fresh.push(order);
    }
    if (fresh.length) {
      this.seen = new Set([...this.seen].slice(-2000));
      try { sessionStorage.setItem(storageKey, JSON.stringify([...this.seen])); } catch { /* Continue in memory. */ }
    }
    return fresh;
  }
}
