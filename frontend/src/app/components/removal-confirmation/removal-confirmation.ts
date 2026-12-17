import { Component, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { RemovalConfirmation } from '../../services/removal-confirmation.service';
import { RecordDialog } from '../record-dialog/record-dialog';

@Component({
  selector: 'app-removal-confirmation',
  imports: [RecordDialog],
  template: `
    @if (confirmation.pending(); as request) {
      <app-record-dialog [title]="step() === 1 ? request.title : 'Confirmación final'" (closed)="confirmation.finish(false)">
        <div class="removal-content">
          <p>{{ request.message }}</p>
          @if (step() === 2) { <p class="removal-warning">Confirma por segunda vez para completar esta acción.</p> }
          <div class="removal-actions">
            <button type="button" (click)="confirmation.finish(false)">Cancelar</button>
            @if (step() === 1) {
              <button type="button" (click)="review()">Continuar</button>
            } @else {
              <button type="button" class="removal-final" (click)="confirmation.finish(true)">{{ request.action }}</button>
            }
          </div>
        </div>
      </app-record-dialog>
    }
  `,
  styleUrl: './removal-confirmation.scss',
})
export class RemovalConfirmationDialog implements OnDestroy {
  readonly confirmation = inject(RemovalConfirmation);
  readonly step = signal(1);
  private readonly dialog = viewChild(RecordDialog);
  review(): void {
    this.step.set(2);
    requestAnimationFrame(() => this.dialog()?.focusHeading());
  }
  ngOnDestroy(): void { this.confirmation.finish(false); }
}
