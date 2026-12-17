import { TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeEsPe from '@angular/common/locales/es-PE';
import { INITIAL_CATALOG } from '../../../../data/catalog-seed';
import { DEFAULT_DAILY_PRICES } from '../../../../models/catalog.models';
import { StaffOrder } from '../../../../models/operations.models';
import { LocalOperationsApi } from '../../../../services/local-operations-api.service';
import { OperationsOrderForm } from './operations-order-form';

describe('Order editor dialog', () => {
  registerLocaleData(localeEsPe);
  const product = { ...INITIAL_CATALOG[0], active: true };
  const existing: StaffOrder = {
    id: 12, number: '0012', method: 'table', tableLabel: '4',
    customerName: '', customerPhone: '', payment: null, address: null, reference: null, items: [],
    trackingId: 'test-order', status: 'pending', subtotalCents: 0, packagingCents: 0, totalCents: 0,
    createdAt: '2026-11-14T15:00:00Z', updatedAt: '2026-11-14T15:00:00Z',
  };
  let saveStaffOrder: jasmine.Spy;
  let staffAvailability: jasmine.Spy;

  beforeEach(() => {
    saveStaffOrder = jasmine.createSpy().and.resolveTo({ order: existing });
    staffAvailability = jasmine.createSpy().and.resolveTo({ available: {} });
    TestBed.configureTestingModule({
      imports: [OperationsOrderForm],
      providers: [{
        provide: LocalOperationsApi,
        useValue: {
          catalog: () => Promise.resolve({ items: [product], prices: DEFAULT_DAILY_PRICES }),
          orderModifiers: () => Promise.resolve({ modifiers: [{ id: 1, name: 'Sin cebolla' }] }),
          staffAvailability,
          saveStaffOrder,
        },
      }],
    });
  });

  async function open(order: StaffOrder | null = null) {
    const fixture = TestBed.createComponent(OperationsOrderForm);
    fixture.componentRef.setInput('order', order);
    const closed = jasmine.createSpy();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog')!;
    const close = dialog.querySelector<HTMLButtonElement>('header button')!;
    return { fixture, dialog, close, closed };
  }

  function changeTable(dialog: HTMLDialogElement, value: string): void {
    const input = dialog.querySelector<HTMLInputElement>('[name="table"]')!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('cleans staff phone input and flags an incomplete number', async () => {
    const { fixture, dialog } = await open(existing);
    const phone = dialog.querySelector<HTMLInputElement>('input[name="phone"]')!;
    phone.value = '98765'; phone.dispatchEvent(new Event('input'));
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(dialog.textContent).toContain('Ingresa exactamente 9 dígitos.');
    phone.value = '+51 987 654 321abc'; phone.dispatchEvent(new Event('input'));
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(phone.value).toBe('987654321');
    expect(fixture.componentInstance.customer.phone).toBe('987654321');
    expect(phone.getAttribute('aria-invalid')).toBe('false');
    fixture.destroy();
  });

  it('opens an existing order in a modal and closes it without a prompt if unchanged', async () => {
    const { dialog, close, closed } = await open(existing);
    expect(dialog.matches(':modal')).toBeTrue();
    expect(dialog.querySelector('h2')?.textContent).toContain('#0012');
    expect(document.activeElement).toBe(dialog.querySelector('h2'));
    close.click();
    expect(dialog.open).toBeFalse();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('protects an unsaved order on Escape and lets staff continue or discard', async () => {
    const { fixture, dialog, close, closed } = await open();
    changeTable(dialog, 'Terraza');
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    fixture.detectChanges();
    expect(escape.defaultPrevented).toBeTrue();
    expect(dialog.open).toBeTrue();
    expect(closed).not.toHaveBeenCalled();
    const keepEditing = dialog.querySelector<HTMLButtonElement>('.discard-actions button')!;
    keepEditing.click();
    fixture.detectChanges();
    expect(dialog.querySelector<HTMLInputElement>('[name="table"]')?.value).toBe('Terraza');
    close.click();
    fixture.detectChanges();
    dialog.querySelector<HTMLButtonElement>('.discard')!.click();
    expect(dialog.open).toBeFalse();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('submits the order using the button in the fixed footer', async () => {
    const { fixture, dialog } = await open();
    changeTable(dialog, '4');
    const editor = fixture.componentInstance;
    editor.productKey = product.item_key;
    editor.addLine();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const register = dialog.querySelector<HTMLButtonElement>('footer button[type="submit"]')!;
    expect(dialog.querySelector('.modifier-settings')).toBeNull();
    expect(dialog.textContent).not.toContain('Configurar opciones de preparación');
    editor.applyModifier(editor.lines[0], 'Sin cebolla');
    expect(register.disabled).toBeFalse();
    register.click();
    await fixture.whenStable();
    expect(saveStaffOrder).toHaveBeenCalledWith(
      jasmine.objectContaining({
        customer: jasmine.objectContaining({ tableLabel: '4' }),
        items: [jasmine.objectContaining({ productId: product.source_id, quantity: 1, modifiers: ['Sin cebolla'] })],
      }),
      null,
      jasmine.any(String),
    );
    expect(dialog.open).toBeFalse();
  });

  it('takes a table order through the digital menu and preserves the selected table, quantities and notes', async () => {
    staffAvailability.and.resolveTo({ available: { [product.item_key]: 2 } });
    const fixture = TestBed.createComponent(OperationsOrderForm);
    fixture.componentRef.setInput('order', null);
    fixture.componentRef.setInput('initialTable', 'M3');
    fixture.componentRef.setInput('initialTableId', 'table-3');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.querySelector('h2')?.textContent).toContain('Mesa M3');
    expect(dialog.querySelector('[name="product"]')).toBeNull();
    expect(dialog.querySelector('[name="table"]')).toBeNull();
    expect(dialog.querySelector('.portion-stock')?.textContent).toContain('2 porciones disponibles');
    dialog.querySelector<HTMLButtonElement>('app-product-card button')!.click();
    fixture.detectChanges();
    expect(dialog.querySelector('app-product-card .stepper span')?.textContent?.trim()).toBe('1');
    dialog.querySelector<HTMLButtonElement>('app-product-card .stepper button:last-child')!.click();
    fixture.detectChanges();
    expect(dialog.querySelector('app-product-card .stepper span')?.textContent?.trim()).toBe('2');
    expect(dialog.querySelector<HTMLButtonElement>('app-product-card .stepper button:last-child')!.disabled).toBeTrue();
    expect(saveStaffOrder).not.toHaveBeenCalled();
    dialog.querySelector<HTMLButtonElement>('footer .primary')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    for (const name of ['method', 'table', 'payment', 'phone']) {
      expect(dialog.querySelector('[name="' + name + '"]')).withContext('No field ' + name + ' in table review').toBeNull();
    }
    expect(dialog.querySelector('[name="customer"]')).not.toBeNull();
    expect(dialog.querySelector('footer button[type="submit"]')?.textContent).toContain('Enviar a Cocina');
    const editor = fixture.componentInstance;
    editor.lines[0].quantity = 2;
    editor.lines[0].notes = 'Servir juntos';
    editor.applyModifier(editor.lines[0], 'Sin cebolla');
    fixture.detectChanges();
    await fixture.whenStable();
    dialog.querySelector<HTMLButtonElement>('footer button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(saveStaffOrder).toHaveBeenCalledWith(jasmine.objectContaining({
      customer: jasmine.objectContaining({ method: 'table', tableLabel: 'M3', tableId: 'table-3' }),
      items: [jasmine.objectContaining({ productId: product.source_id, quantity: 2, notes: 'Servir juntos', modifiers: ['Sin cebolla'] })],
      expectedTotalCents: Math.round(product.price! * 100) * 2,
    }), null, jasmine.any(String));
  });

  it('selects each main first and requires a separate entry and type for each daily menu', async () => {
    const { fixture } = await open();
    const editor = fixture.componentInstance;
    editor.catalog.set([
      { ...product, item_key: 'fondo-main', kind: 'fondo', source_id: 'main', price: null },
      { ...product, item_key: 'entrada-soup', kind: 'entrada', source_id: 'soup', price: null },
      { ...product, item_key: 'entrada-salad', kind: 'entrada', source_id: 'salad', price: null },
    ]);
    editor.selectMenuSection('daily');
    editor.addMenuProduct(editor.menuProducts()[0]);
    editor.addMenuProduct(editor.menuProducts()[0]);
    expect(editor.productQuantity(editor.menuProducts()[0])).toBe(2);
    expect(editor.incompleteMenus).toBeTrue();
    editor.reviewMenu();
    expect(editor.reviewing()).toBeFalse();
    editor.lines[0].menuStarterKey = 'entrada-soup';
    editor.lines[0].draftMenuType = 'ejecutivo';
    editor.updateMenuLine(editor.lines[0]);
    expect(editor.lines[0].productId).toBe('menu-dia__main__soup__ejecutivo');
    expect(editor.lines[0].unitPriceCents).toBe(DEFAULT_DAILY_PRICES.ejecutivo * 100);
    expect(editor.incompleteMenus).toBeTrue();
    editor.lines[1].menuStarterKey = 'entrada-salad';
    editor.updateMenuLine(editor.lines[1]);
    expect(editor.incompleteMenus).toBeFalse();
    expect(editor.lines[1].productId).toBe('menu-dia__main__salad__economico');
    expect(editor.lines[0].unitPriceCents).toBe(DEFAULT_DAILY_PRICES.ejecutivo * 100);
  });

  it('shows starter photos for each selected main and preserves independent selections', async () => {
    const { fixture, dialog } = await open();
    fixture.componentRef.setInput('initialTable', 'M2');
    const editor = fixture.componentInstance;
    editor.catalog.set([
      { ...product, item_key: 'fondo-main', kind: 'fondo', source_id: 'main', price: null },
      { ...product, item_key: 'entrada-soup', kind: 'entrada', source_id: 'soup', name: 'Sopa', image_url: '/sopa.webp', price: null },
      { ...product, item_key: 'entrada-salad', kind: 'entrada', source_id: 'salad', name: 'Ensalada', image_url: '/ensalada.webp', price: null },
      { ...product, item_key: 'entrada-other', kind: 'entrada', source_id: 'other', name: 'Otra entrada', image_url: null, price: null },
    ]);
    editor.selectMenuSection('daily');
    editor.addMenuProduct(editor.menuProducts()[0]);
    editor.addMenuProduct(editor.menuProducts()[0]);
    fixture.detectChanges();
    const pickers = dialog.querySelectorAll<HTMLDetailsElement>('.starter-picker');
    expect(pickers.length).toBe(2);
    expect(pickers[0].open).toBeTrue();
    expect(pickers[0].querySelectorAll('.starter-options img').length).toBe(2);
    expect(pickers[0].querySelector('.starter-no-photo')?.textContent).toContain('Sin foto');
    pickers[0].querySelector<HTMLButtonElement>('.starter-options button')!.click();
    fixture.detectChanges();
    expect(pickers[0].open).toBeFalse();
    expect(pickers[0].querySelector('summary img')?.getAttribute('src')).toBe('/sopa.webp');
    expect(pickers[1].open).toBeTrue();
    expect(editor.lines[1].menuStarterKey).toBe('');
    expect(editor.incompleteMenus).toBeTrue();
    pickers[1].querySelectorAll<HTMLButtonElement>('.starter-options button')[1].click();
    fixture.detectChanges();
    expect(editor.lines[0].menuStarterKey).toBe('entrada-soup');
    expect(editor.lines[1].menuStarterKey).toBe('entrada-salad');
    expect(pickers[1].querySelector('summary img')?.getAttribute('src')).toBe('/ensalada.webp');
    expect(editor.incompleteMenus).toBeFalse();
  });
});
