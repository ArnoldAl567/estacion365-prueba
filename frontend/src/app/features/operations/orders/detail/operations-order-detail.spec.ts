import { registerLocaleData } from '@angular/common';
import localeEsPe from '@angular/common/locales/es-PE';
import { TestBed } from '@angular/core/testing';
import { StaffOrder } from '../../../../models/operations.models';
import { OperationsOrderDetail } from './operations-order-detail';

describe('Order detail modal', () => {
  registerLocaleData(localeEsPe);
  it('opens a closed order in a centered modal and closes without changing the order', () => {
    TestBed.configureTestingModule({ imports: [OperationsOrderDetail] });
    const fixture = TestBed.createComponent(OperationsOrderDetail);
    const order: StaffOrder = {
      id: 9, number: '0009', trackingId: 'test', status: 'delivered', method: 'table', tableLabel: 'M1',
      customerName: 'Cliente', customerPhone: '', address: null, reference: null, payment: null,
      subtotalCents: 1200, packagingCents: 0, totalCents: 1200, items: [],
      createdAt: '2026-11-28T18:00:00Z', updatedAt: '2026-11-28T19:00:00Z',
    };
    fixture.componentRef.setInput('data', order);
    const closed = jasmine.createSpy();
    const advanced = jasmine.createSpy();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.advanced.subscribe(advanced);
    fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.matches(':modal')).toBeTrue();
    expect(dialog.textContent).toContain('Pedido #0009');
    expect(dialog.querySelector('footer')).toBeNull();
    expect(getComputedStyle(dialog).marginLeft).not.toBe('0px');
    expect(getComputedStyle(dialog).maxHeight).not.toBe('none');
    dialog.querySelector<HTMLButtonElement>('[aria-label="Cerrar detalle del pedido"]')!.click();
    expect(dialog.open).toBeFalse();
    expect(advanced).not.toHaveBeenCalled();
    expect(order.status).toBe('delivered');
    fixture.destroy();
  });
});
