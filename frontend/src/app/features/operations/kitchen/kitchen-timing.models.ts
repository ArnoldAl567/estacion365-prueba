export type KitchenState = 'pending' | 'preparing' | 'ready';
export interface KitchenLimit { minutes: number; enabled: boolean; sound: boolean }
export interface KitchenTiming { revision: number; available: boolean; limits: Record<KitchenState, KitchenLimit> }
export const DEFAULT_KITCHEN_TIMING: KitchenTiming = {
  revision: 0, available: false,
  limits: { pending: { minutes: 5, enabled: true, sound: true }, preparing: { minutes: 20, enabled: true, sound: true }, ready: { minutes: 5, enabled: true, sound: true } },
};
