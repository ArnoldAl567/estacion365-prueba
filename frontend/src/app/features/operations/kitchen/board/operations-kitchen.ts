import { DatePipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { RecordDialog } from '../../../../components/record-dialog/record-dialog';
import { ORDER_STATUSES, OrderStatus, ProductionTicket, StaffOrder, staffOrderMethod } from '../../../../models/operations.models';
import { DEFAULT_KITCHEN_TIMING } from '../kitchen-timing.models';
import { kitchenStateTime } from '../kitchen-delay-alerts';
import { kitchenPrintDocument } from './kitchen-print-document';

const DIRECT_PRINT_TIMEOUT = 12_000;

@Component({
  selector: 'app-operations-kitchen',
  imports: [DatePipe, RecordDialog],
  templateUrl: './operations-kitchen.html',
  styleUrl: './operations-kitchen.scss',
})
export class OperationsKitchen {
  readonly orders = input<StaffOrder[]>([]);
  readonly canPrepare = input(false);
  readonly canEdit = input(false);
  readonly editRequested = output<StaffOrder>();
  readonly changing = input(new Set<number>());
  readonly now = input(Date.now());
  readonly timing = input(DEFAULT_KITCHEN_TIMING);
  stateTime(order: StaffOrder, ticket: ProductionTicket) { return kitchenStateTime(order, ticket, this.timing(), this.now()); }
  stateElapsed(order: StaffOrder, ticket: ProductionTicket): string {
    const seconds = this.stateTime(order, ticket).seconds;
    return seconds === null ? 'Sin hora de estado' : `${Math.floor(seconds / 60).toString().padStart(2, '0')} min ${(seconds % 60).toString().padStart(2, '0')} s`;
  }
  readonly detailsRequested = output<StaffOrder>();
  readonly advanced = output<StaffOrder>();
  readonly ticketAdvanced = output<{ order: StaffOrder; ticket: ProductionTicket }>();
  readonly cancellationRequested = output<StaffOrder>();
  readonly lanes = ORDER_STATUSES.slice(0, 3);
  readonly printError = signal<{ orderId: number; message: string; offerBrowserPrint: boolean } | null>(null);
  readonly printingOrderId = signal<number | null>(null);
  readonly printPreview = signal<Document | null>(null);
  readonly previewReady = signal(false);
  readonly previewError = signal('');

  readonly ticketsByLane = computed(() => {
    const lanes = new Map<OrderStatus, { order: StaffOrder; ticket: ProductionTicket }[]>(
      this.lanes.map((lane) => [lane.id, []]),
    );
    for (const order of [...this.orders()].reverse()) {
      if (order.status === 'delivered' || order.status === 'cancelled') continue;
      const ticket = order.tickets?.find((entry) => entry.center === 'kitchen');
      if (ticket) lanes.get(ticket.status)?.push({ order, ticket });
    }
    return lanes;
  });

  async print(order: StaffOrder, ticket: ProductionTicket, useBrowser = false): Promise<void> {
    if (this.printingOrderId() !== null) return;
    this.printError.set(null);
    const printer = useBrowser ? null : ticket.printer?.trim();
    let jobSent = false;
    try {
      const comanda = kitchenPrintDocument(order, ticket);
      if (!printer) {
        this.previewReady.set(false);
        this.previewError.set('');
        this.printPreview.set(comanda);
        return;
      }
      this.printingOrderId.set(order.id);
      const qz = await this.waitForQz(import('qz-tray').then(async ({ default: qz }) => {
        if (!qz.websocket.isActive()) await qz.websocket.connect();
        return qz;
      }));
      const config = qz.configs.create(printer, { units: 'mm', size: { width: 72 } });
      const html = '<!doctype html>' + comanda.documentElement.outerHTML;
      jobSent = true;
      await this.waitForQz(qz.print(config, [{ type: 'pixel', format: 'html', flavor: 'plain', data: html }]));
    } catch {
      this.printError.set({
        orderId: order.id,
        message: jobSent
          ? 'La impresora no confirmó la comanda. Revisa si salió antes de imprimir otra copia.'
          : printer
            ? 'No se pudo iniciar la impresión directa. Puedes imprimir desde el navegador.'
            : 'No se pudo abrir la vista previa. Inténtalo de nuevo.',
        offerBrowserPrint: !!printer || useBrowser,
      });
    } finally {
      this.printingOrderId.set(null);
    }
  }

  onPrintPreviewLoad(frame: HTMLIFrameElement): void {
    const content = frame.contentDocument;
    const preview = this.printPreview();
    if (content?.URL === 'about:blank' || !preview) return;
    if (!content?.documentElement) {
      this.previewError.set('No se pudo cargar la comanda. Cierra la vista previa e inténtalo de nuevo.');
      return;
    }
    content.replaceChild(content.importNode(preview.documentElement, true), content.documentElement);
    this.previewReady.set(true);
  }

  printFromPreview(frame: HTMLIFrameElement): void {
    const preview = frame.contentWindow;
    if (!this.previewReady() || !preview) return;
    this.previewError.set('');
    try {
      preview.print();
    } catch {
      this.previewError.set('El navegador no pudo abrir el diálogo de impresión. Inténtalo de nuevo.');
    }
  }

  private async waitForQz<T>(operation: Promise<T>): Promise<T> {
    let timeout: number | undefined;
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(() => reject(new Error('QZ Tray no respondió')), DIRECT_PRINT_TIMEOUT);
        }),
      ]);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  minutes(order: StaffOrder): number {
    return Math.max(0, Math.floor((this.now() - new Date(order.createdAt).getTime()) / 60000));
  }
  elapsedTime(order: StaffOrder): string {
    const seconds = Math.max(
      0,
      Math.floor((this.now() - new Date(order.createdAt).getTime()) / 1000),
    );
    const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
    return `${minutes} min ${(seconds % 60).toString().padStart(2, '0')} s`;
  }
  readonly staffOrderMethod = staffOrderMethod;
}
