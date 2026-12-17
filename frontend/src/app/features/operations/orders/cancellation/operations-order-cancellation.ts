import { AfterViewInit, Component, ElementRef, input, OnDestroy, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StaffOrder } from '../../../../models/operations.models';
@Component({ selector: 'app-operations-order-cancellation', imports: [FormsModule], templateUrl: './operations-order-cancellation.html', styleUrl: './operations-order-cancellation.scss' })
export class OperationsOrderCancellation implements AfterViewInit, OnDestroy {
  readonly order = input.required<StaffOrder>();
  readonly busy = input(false);
  readonly cancellationError = input('');
  readonly confirmed = output<string>();
  readonly closed = output<void>();
  readonly cancellationReviewed = signal(false);
  cancellationReason = '';
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  ngAfterViewInit(): void { this.dialog().nativeElement.showModal(); }
  ngOnDestroy(): void { this.dialog().nativeElement.close(); }
  confirmCancellation(): void {
    if (this.busy() || !this.cancellationReason.trim())
      return;
    if (!this.cancellationReviewed()) {
      this.cancellationReviewed.set(true);
      return;
    }
    this.confirmed.emit(this.cancellationReason.trim());
  }
}
