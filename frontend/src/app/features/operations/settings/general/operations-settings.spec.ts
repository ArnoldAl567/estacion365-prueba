import { TestBed } from '@angular/core/testing';
import { LocalOperationsApi } from '../../../../services/local-operations-api.service';
import { OperationsSettingsPanel } from './operations-settings';
import { DEFAULT_KITCHEN_TIMING, KitchenState } from '../../kitchen/kitchen-timing.models';

describe('Settings editing dialogs', () => {
  for (const [state, label] of [['pending', 'Pendientes'], ['preparing', 'Preparando'], ['ready', 'Listos']] as [KitchenState, string][]) {
  it('edits only ' + label + ' from its own row and preserves the other state limits', async () => {
    const timing = { ...structuredClone(DEFAULT_KITCHEN_TIMING), available: true, revision: 3 };
    const workflow = jasmine.createSpy('workflow').and.resolveTo({ centers: [], routes: [], categories: [], methods: [], kitchenTiming: timing });
    TestBed.configureTestingModule({ providers: [{ provide: LocalOperationsApi, useValue: { workflow } }] });
    const fixture = TestBed.createComponent(OperationsSettingsPanel);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('[aria-label="Tiempos de cocina"] button[aria-haspopup="dialog"]').length).toBe(3);
    expect(root.textContent).not.toContain('Editar tiempos');
    root.querySelector<HTMLButtonElement>('[aria-label="Editar alerta de ' + label + '"]')!.click();
    fixture.detectChanges(); await fixture.whenStable();
    expect(root.querySelectorAll('dialog input[type="number"]').length).toBe(1);
    expect(root.querySelector('dialog')?.textContent).toContain('Editar alerta · ' + label);
    const minutes = root.querySelector<HTMLInputElement>('dialog input[type="number"]')!;
    expect(minutes.value).toBe(String(timing.limits[state].minutes));
    minutes.value = '8'; minutes.dispatchEvent(new Event('input')); await fixture.whenStable();
    expect(fixture.componentInstance.data()?.kitchenTiming?.limits).toEqual(DEFAULT_KITCHEN_TIMING.limits);
    await fixture.componentInstance.save('kitchen-timing');
    expect(workflow).toHaveBeenCalledWith('/operations-settings/kitchen-timing', { revision: 3, limits: { ...timing.limits, [state]: { ...timing.limits[state], minutes: 8 } } });
    fixture.detectChanges(); expect(root.querySelector('dialog')).toBeNull();
    fixture.destroy();
  });
  }
  it('opens the existing payment method in a modal and preserves its code when saving', async () => {
    const method = { code: 'cash', name: 'Efectivo', cash: true, active: true };
    const workflow = jasmine.createSpy('workflow').and.resolveTo({ centers: [], routes: [], categories: [], methods: [method] });
    TestBed.configureTestingModule({ providers: [{ provide: LocalOperationsApi, useValue: { workflow } }] });
    const fixture = TestBed.createComponent(OperationsSettingsPanel);
    fixture.componentRef.setInput('mode', 'payments');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('form')).toBeNull();
    root.querySelector<HTMLButtonElement>('[aria-label="Editar medio de pago Efectivo"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector<HTMLInputElement>('dialog input[name="code"]')?.readOnly).toBeTrue();
    expect(root.querySelector<HTMLInputElement>('dialog input[name="name"]')?.value).toBe('Efectivo');
    fixture.componentInstance.method.name = 'Efectivo en caja';
    await fixture.componentInstance.save('methods');
    fixture.detectChanges();
    expect(workflow).toHaveBeenCalledWith('/operations-settings/methods', { ...method, name: 'Efectivo en caja' });
    expect(root.querySelector('dialog')).toBeNull();
    fixture.destroy();
  });
});
