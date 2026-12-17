import { TestBed } from '@angular/core/testing';
import { ProductionTicket, StaffOrder } from '../../../../models/operations.models';
import { OperationsKitchen } from './operations-kitchen';

describe('Kitchen elapsed time', () => {
  const createdAt = '2026-11-07T18:00:00.000-05:00';
  const order = { createdAt } as StaffOrder;

  it('highlights an overdue ticket and clears the alert when preparation starts', () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    const ticket = { center: 'kitchen', name: 'Cocina', status: 'pending', items: [] };
    const pending = { id: 20, number: '0020', createdAt, status: 'pending', tickets: [ticket] };
    const now = Date.parse(createdAt) + 5 * 60000;
    fixture.componentRef.setInput('now', now);
    fixture.componentRef.setInput('orders', [pending]);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.overdue-pending')).not.toBeNull();
    expect(root.textContent).toContain('Tiempo excedido');
    fixture.componentRef.setInput('orders', [{ ...pending, status: 'preparing', tickets: [{ ...ticket, status: 'preparing', startedAt: new Date(now).toISOString() }] }]);
    fixture.detectChanges();
    expect(root.querySelector('.overdue')).toBeNull();
    expect(root.querySelector('.ticket-timer')?.textContent?.trim()).toBe('00 min 00 s');
    expect(root.querySelector('.ticket-total-time')?.textContent).toContain('05 min 00 s');
    fixture.destroy();
  });

  it('shows food and drinks in one kitchen ticket without area tabs', () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    const items = [{ name: 'Arroz con mariscos', quantity: 1 }, { name: 'Limonada', quantity: 2 }];
    fixture.componentRef.setInput('orders', [{ id: 1, number: '0001', createdAt, status: 'pending', method: 'table', tableLabel: 'M1',
      tickets: [{ center: 'kitchen', name: 'Cocina', status: 'pending', items }] }]);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Arroz con mariscos');
    expect(root.textContent).toContain('Limonada');
    expect(root.querySelectorAll('.kitchen-ticket').length).toBe(1);
    expect(root.querySelector('nav')).toBeNull();
    expect(root.textContent).not.toContain('Barra');
    fixture.destroy();
  });

  it('loads the order in Cocina and prints only after the preview is ready and confirmed', async () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    const browserPopup = spyOn(window, 'open');
    const preparing = {
      id: 2, number: '0002', createdAt, status: 'preparing', method: 'table', tableLabel: 'M4',
      tickets: [{ center: 'kitchen', name: 'Cocina', printer: null, status: 'preparing', items: [{
        quantity: 2, main: 'Ají de gallina', menuType: 'Económico', starter: 'Sopa', modifiers: ['Sin ají'], notes: 'Servir juntos',
      }] }],
    };
    fixture.componentRef.setInput('orders', [preparing]);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.preparing .ticket-print') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    const frame = fixture.nativeElement.querySelector('dialog[open] iframe') as HTMLIFrameElement;
    const printButton = fixture.nativeElement.querySelector('dialog[open] .ops-primary') as HTMLButtonElement;
    expect(printButton.disabled).toBeTrue();
    if (!fixture.componentInstance.previewReady()) {
      await new Promise<void>(resolve => frame.addEventListener('load', () => {
        if (frame.contentDocument?.querySelector('main')) resolve();
      }));
    }
    fixture.detectChanges();
    const print = spyOn(frame.contentWindow!, 'print');
    expect(printButton.disabled).toBeFalse();
    expect(print).not.toHaveBeenCalled();
    printButton.click();
    expect(print).toHaveBeenCalledTimes(1);
    expect(browserPopup).not.toHaveBeenCalled();
    const content = frame.contentDocument!.body.textContent;
    for (const detail of ['Comanda #0002', 'Mesa M4', '2 × Ají de gallina', 'Económico', 'Sopa', 'Sin ají', 'Servir juntos']) {
      expect(content).toContain(detail);
    }
    expect(fixture.componentInstance.printError()).toBeNull();
    fixture.nativeElement.querySelector('dialog[open] header button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog[open]')).toBeNull();
    fixture.destroy();
  });

  it('uses the configured printer and offers a manual browser print after a direct printing error', async () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    const { default: qz } = await import('qz-tray');
    spyOn(qz.websocket, 'isActive').and.returnValue(true);
    const config = { getPrinter: () => 'Cocina térmica' };
    spyOn(qz.configs, 'create').and.returnValue(config);
    const print = spyOn(qz, 'print').and.rejectWith(new Error('Impresora desconectada'));
    const browserPrint = spyOn(window, 'open');
    const ticket: ProductionTicket = { center: 'kitchen', name: 'Cocina', status: 'ready', printer: 'Cocina térmica', items: [] };
    const ready = { ...order, id: 3, number: '0003', status: 'ready', method: 'pickup', tickets: [ticket] } as StaffOrder;
    fixture.componentRef.setInput('orders', [ready]);
    fixture.detectChanges();

    await fixture.componentInstance.print(ready, ticket);
    fixture.detectChanges();

    expect(qz.configs.create).toHaveBeenCalledOnceWith('Cocina térmica', { units: 'mm', size: { width: 72 } });
    expect(print).toHaveBeenCalledOnceWith(config, [jasmine.objectContaining({ data: jasmine.stringMatching('Comanda #0003') })]);
    expect(browserPrint).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.ready [role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.ready .ticket-print:last-child')?.textContent).toContain('Imprimir desde el navegador');
    fixture.destroy();
  });

  it('unlocks printing and does not submit a job if QZ Tray connects after the timeout', async () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    const { default: qz } = await import('qz-tray');
    spyOn(qz.websocket, 'isActive').and.returnValue(false);
    let connectLate!: () => void;
    spyOn(qz.websocket, 'connect').and.returnValue(new Promise<void>(resolve => { connectLate = resolve; }));
    const print = spyOn(qz, 'print');
    const schedule = window.setTimeout.bind(window);
    const timers = spyOn(window, 'setTimeout').and.callThrough();
    timers.withArgs(jasmine.any(Function), 12_000).and.callFake(handler => schedule(handler, 0));
    const ticket: ProductionTicket = { center: 'kitchen', name: 'Cocina', status: 'preparing', printer: 'Cocina térmica', items: [] };

    await fixture.componentInstance.print({ ...order, id: 4, number: '0004' }, ticket);
    expect(fixture.componentInstance.printingOrderId()).toBeNull();
    expect(fixture.componentInstance.printError()?.offerBrowserPrint).toBeTrue();
    connectLate();
    await Promise.resolve();
    expect(print).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('identifies all three service types and restricts a mesero to delivery actions', () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    fixture.componentRef.setInput('canEdit', true);
    const ticket = { center: 'kitchen', name: 'Cocina', status: 'pending', items: [] };
    fixture.componentRef.setInput('orders', [
      { id: 1, number: '0001', createdAt, status: 'pending', method: 'table', tableLabel: 'M1', tickets: [ticket] },
      { id: 2, number: '0002', createdAt, status: 'pending', method: 'delivery', tickets: [ticket] },
      { id: 3, number: '0003', createdAt, status: 'ready', method: 'pickup', tickets: [{ ...ticket, status: 'ready' }] },
    ]);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Mesa · M1'); expect(root.textContent).toContain('Delivery'); expect(root.textContent).toContain('Para recoger');
    expect(root.textContent).not.toContain('Iniciar preparación');
    expect(root.textContent).toContain('Editar pedido');
    const delivered = spyOn(fixture.componentInstance.advanced, 'emit');
    root.querySelector<HTMLButtonElement>('.ticket-action.ready')!.click();
    expect(delivered).toHaveBeenCalledWith(jasmine.objectContaining({ id: 3 }));
    fixture.componentRef.setInput('canPrepare', true); fixture.detectChanges();
    expect(root.textContent).toContain('Iniciar preparación');
    fixture.destroy();
  });

  it('rolls seconds into minutes without losing elapsed time', () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    fixture.componentRef.setInput('now', Date.parse(createdAt) + 59000);
    expect(fixture.componentInstance.elapsedTime(order)).toBe('00 min 59 s');
    fixture.componentRef.setInput('now', Date.parse(createdAt) + 60000);
    expect(fixture.componentInstance.elapsedTime(order)).toBe('01 min 00 s');
    fixture.destroy();
  });

  it('keeps counting minutes beyond one hour', () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    fixture.componentRef.setInput('now', Date.parse(createdAt) + 3601000);
    expect(fixture.componentInstance.elapsedTime(order)).toBe('60 min 01 s');
    fixture.destroy();
  });

  it('does not display negative time when the computer clock is behind', () => {
    const fixture = TestBed.createComponent(OperationsKitchen);
    fixture.componentRef.setInput('now', Date.parse(createdAt) - 1000);
    expect(fixture.componentInstance.elapsedTime(order)).toBe('00 min 00 s');
    fixture.destroy();
  });
});
