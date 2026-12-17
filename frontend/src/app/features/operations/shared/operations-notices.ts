import { Injectable } from '@angular/core';
import { createTransientNotice } from '../../../services/transient-notice';
@Injectable()
export class OperationsNotices {
  private readonly transient = createTransientNotice();
  readonly notice = this.transient.value;
  show(message: string): void { this.transient.show(message); }
  dismiss(): void { this.transient.show(''); }
}
