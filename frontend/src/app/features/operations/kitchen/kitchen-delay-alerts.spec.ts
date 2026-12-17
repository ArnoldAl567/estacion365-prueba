import { KitchenDelayAlerts, kitchenStateTime } from './kitchen-delay-alerts';
import { DEFAULT_KITCHEN_TIMING } from './kitchen-timing.models';
import { ProductionTicket, StaffOrder } from '../../../models/operations.models';

describe('Kitchen state time limits', () => {
  const ticket: ProductionTicket = { center: 'kitchen', name: 'Cocina', printer: null, status: 'pending', items: [] };
  const order = { id: 901, number: '0901', status: 'pending', createdAt: '2026-11-29T12:00:00Z', tickets: [ticket] } as StaffOrder;
  beforeEach(() => sessionStorage.removeItem('estacion-kitchen-alerts:991'));
  afterEach(() => sessionStorage.removeItem('estacion-kitchen-alerts:991'));
  it('uses the frozen preparation estimate for visual and sound alerts without changing global limits', () => {
    const timing = structuredClone(DEFAULT_KITCHEN_TIMING);
    timing.limits.preparing.minutes = 90;
    const current = { ...ticket, status: 'preparing' as const, startedAt: order.createdAt, preparationMinutes: 16 };
    const preparing = { ...order, status: 'preparing' as const, tickets: [current] };
    const now = Date.parse(order.createdAt) + 16 * 60000;
    expect(kitchenStateTime(order, current, timing, now - 1000).overdue).toBeFalse();
    expect(kitchenStateTime(order, current, timing, now).overdue).toBeTrue();
    expect(timing.limits.preparing.minutes).toBe(90);
    const tracker = new KitchenDelayAlerts();
    expect(tracker.collect(991, [preparing], timing, now).length).toBe(1);
    expect(tracker.collect(991, [preparing], timing, now + 60000).length).toBe(0);
    timing.limits.preparing.enabled = false;
    expect(kitchenStateTime(order, current, timing, now).overdue).toBeFalse();
    expect(kitchenStateTime(order, { ...current, preparationMinutes: null }, timing, now).limit?.minutes).toBe(90);
    expect(kitchenStateTime(order, { ...current, status: 'ready', readyAt: order.createdAt }, timing, now).limit?.minutes).toBe(5);
  });
  it('counts each state from its actual start and skips old orders with unknown state times', () => {
    expect(kitchenStateTime(order, ticket, DEFAULT_KITCHEN_TIMING, Date.parse('2026-11-29T12:04:59Z')).overdue).toBeFalse();
    expect(kitchenStateTime(order, ticket, DEFAULT_KITCHEN_TIMING, Date.parse('2026-11-29T12:05:00Z')).overdue).toBeTrue();
    const preparing = { ...ticket, status: 'preparing' as const, startedAt: '2026-11-29T12:30:00Z' };
    expect(kitchenStateTime(order, preparing, DEFAULT_KITCHEN_TIMING, Date.parse('2026-11-29T12:31:00Z')).seconds).toBe(60);
    expect(kitchenStateTime(order, preparing, DEFAULT_KITCHEN_TIMING, Date.parse('2026-11-29T12:49:59Z')).overdue).toBeFalse();
    expect(kitchenStateTime(order, preparing, DEFAULT_KITCHEN_TIMING, Date.parse('2026-11-29T12:50:00Z')).overdue).toBeTrue();
    const ready = { ...ticket, status: 'ready' as const, readyAt: '2026-11-29T13:00:00Z' };
    expect(kitchenStateTime(order, ready, DEFAULT_KITCHEN_TIMING, Date.parse('2026-11-29T13:05:00Z')).overdue).toBeTrue();
    expect(kitchenStateTime(order, { ...ticket, status: 'ready' }, DEFAULT_KITCHEN_TIMING, Date.parse('2026-11-29T13:05:00Z')).overdue).toBeFalse();
  });
  it('uses configured limits for every state, including a preparation limit different from twenty minutes', () => {
    const timing = structuredClone(DEFAULT_KITCHEN_TIMING);
    timing.limits.pending.minutes = 7; timing.limits.preparing.minutes = 25; timing.limits.ready.minutes = 4;
    const now = Date.parse(order.createdAt);
    for (const [status, minutes] of [['pending', 7], ['preparing', 25], ['ready', 4]] as const) {
      const current = { ...ticket, status, startedAt: order.createdAt, readyAt: order.createdAt };
      expect(kitchenStateTime(order, current, timing, now + minutes * 60000 - 1000).overdue).withContext(status).toBeFalse();
      expect(kitchenStateTime(order, current, timing, now + minutes * 60000).overdue).withContext(status).toBeTrue();
    }
  });
  it('notifies once per state even across reloads and ignores disabled sound or completed orders', () => {
    const tracker = new KitchenDelayAlerts();
    const now = Date.parse('2026-11-29T12:06:00Z');
    expect(tracker.collect(991, [order], DEFAULT_KITCHEN_TIMING, now).length).toBe(1);
    expect(tracker.collect(991, [order], DEFAULT_KITCHEN_TIMING, now).length).toBe(0);
    expect(new KitchenDelayAlerts().collect(991, [order], DEFAULT_KITCHEN_TIMING, now).length).toBe(0);
    const ready = { ...order, status: 'ready' as const, tickets: [{ ...ticket, status: 'ready' as const, readyAt: order.createdAt }] };
    expect(tracker.collect(991, [ready], DEFAULT_KITCHEN_TIMING, now).length).toBe(1);
    const muted = structuredClone(DEFAULT_KITCHEN_TIMING); muted.limits.pending.sound = false;
    expect(tracker.collect(991, [{ ...order, id: 902 }], muted, now).length).toBe(0);
    expect(tracker.collect(991, [{ ...order, id: 903, status: 'delivered' }], DEFAULT_KITCHEN_TIMING, now).length).toBe(0);
    muted.limits.pending.enabled = false;
    expect(kitchenStateTime(order, ticket, muted, now).overdue).toBeFalse();
  });
});
