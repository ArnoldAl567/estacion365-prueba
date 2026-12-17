import { Component, inject } from '@angular/core';
import { OperationsPermissions } from '../../navigation/operations-permissions';
import { OperationsOrderActions } from '../operations-order-actions';
import { OperationsOrderForm } from '../form/operations-order-form';
import { OperationsOrderDetail } from '../detail/operations-order-detail';
import { OperationsOrderCancellation } from '../cancellation/operations-order-cancellation';
@Component({ selector: 'app-operations-order-dialogs', imports: [OperationsOrderForm, OperationsOrderDetail, OperationsOrderCancellation], template: `
  @if (permissions.canTakeOrders() && actions.editor(); as draft) {
  <app-operations-order-form [order]="draft === 'new' ? null : draft" [initialTable]="actions.editorTable()" [initialTableId]="actions.editorTableId()" [initialMethod]="actions.editorMethod()" (saved)="actions.orderSaved($event)" (closed)="actions.editor.set(null)" />
  }
  @if (actions.selected(); as order) {
  <app-operations-order-detail [data]="order" [canPrepare]="permissions.canPrepare()" [busy]="actions.changing().has(order.id)" (closed)="actions.selected.set(null)" (advanced)="actions.advance($event)" (cancellationRequested)="actions.requestCancellation($event)" />
  }
  @if (actions.cancellation(); as order) {
  <app-operations-order-cancellation [order]="order" [busy]="actions.changing().has(order.id)" [cancellationError]="actions.cancellationError()" (confirmed)="actions.cancel($event)" (closed)="actions.cancellation.set(null)" />
  }
`, styles: ':host { display: contents; }' })
export class OperationsOrderDialogs {
  readonly actions = inject(OperationsOrderActions);
  readonly permissions = inject(OperationsPermissions);
}
