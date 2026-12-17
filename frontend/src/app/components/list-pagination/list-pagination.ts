import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-list-pagination',
  template: `
    <nav class="list-pagination" [attr.aria-label]="label()">
      <span class="page-summary" role="status"><span>{{ total() ? (page() - 1) * 10 + 1 : 0 }}–{{ end() }} de {{ total() }} registros</span><span class="page-number">Página {{ page() }} de {{ lastPage() }}</span></span>
      <div><button type="button" [disabled]="busy() || page() <= 1" (click)="pageChange.emit(1)" aria-label="Primera página">«</button>
      <button type="button" [disabled]="busy() || page() <= 1" (click)="pageChange.emit(page() - 1)">Anterior</button>
      <button type="button" [disabled]="busy() || page() >= lastPage()" (click)="pageChange.emit(page() + 1)">Siguiente</button>
      <button type="button" [disabled]="busy() || page() >= lastPage()" (click)="pageChange.emit(lastPage())" aria-label="Última página">»</button></div>
    </nav>`,
  styleUrl: './list-pagination.scss',
})
export class ListPagination {
  readonly page = input(1);
  readonly total = input(0);
  readonly busy = input(false);
  readonly label = input('Paginación de registros');
  readonly pageChange = output<number>();
  readonly lastPage = computed(() => Math.max(1, Math.ceil(this.total() / 10)));
  readonly end = computed(() => Math.min(this.page() * 10, this.total()));
}
