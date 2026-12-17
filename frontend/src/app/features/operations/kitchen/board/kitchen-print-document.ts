import { ProductionTicket, StaffOrder, staffOrderMethod } from '../../../../models/operations.models';

const orderDate = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima',
});

export function kitchenPrintDocument(order: StaffOrder, ticket: ProductionTicket): Document {
  const title = `Comanda #${order.number}`;
  const print = document.implementation.createHTMLDocument(title);
  print.documentElement.lang = 'es-PE';

  function appendText(parent: HTMLElement, tag: string, text: string): void {
    const element = print.createElement(tag);
    element.textContent = text;
    parent.append(element);
  }

  appendText(print.head, 'style', `
    @page { margin: 3mm; }
    body { margin: 0; color: #000; background: #fff; font: 12pt/1.3 Arial, sans-serif; }
    main { max-width: 72mm; margin: 0 auto; overflow-wrap: anywhere; }
    h1 { font-size: 18pt; margin: 0 0 2mm; }
    p { margin: 1mm 0 0; }
    ul { padding: 0; margin: 3mm 0 0; list-style: none; }
    li { padding: 2mm 0; border-top: 1px dashed #000; break-inside: avoid; }
  `);
  const main = print.createElement('main');
  print.body.append(main);
  appendText(main, 'h1', title);
  appendText(main, 'strong', `${staffOrderMethod(order)} · ${ticket.name}`);
  const receivedAt = new Date(order.createdAt);
  if (Number.isFinite(receivedAt.getTime())) appendText(main, 'p', `Recibido el ${orderDate.format(receivedAt)}`);

  const items = print.createElement('ul');
  main.append(items);
  for (const item of ticket.items) {
    const line = print.createElement('li');
    appendText(line, 'strong', `${item.quantity} × ${item.main ?? item.name}`);
    if (item.menuType) appendText(line, 'p', `Menú ${item.menuType}`);
    if (item.starter) appendText(line, 'p', `Entrada · ${item.starter}`);
    if (item.modifiers?.length) appendText(line, 'p', item.modifiers.join(' · '));
    if (item.notes) appendText(line, 'p', `Nota · ${item.notes}`);
    items.append(line);
  }
  return print;
}
