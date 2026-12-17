import { Component, input } from '@angular/core';
import { ListPagination } from './list-pagination';
import { createListPagination } from '../../services/list-pagination';

@Component({
  selector: 'app-paged-report-table', imports: [ListPagination],
  template: `<div class="workflow-table" tabindex="0" role="region" [attr.aria-label]="title()"><table>
    <thead><tr>@for (column of columns(); track $index) { <th scope="col">{{ column }}</th> }</tr></thead>
    <tbody>@for (row of pager.rows(); track $index) { <tr>@for (cell of row; track $index) { <td>{{ cell }}</td> }</tr> }
      @empty { <tr><td [attr.colspan]="columns().length">Sin registros en el período.</td></tr> }</tbody>
    </table></div>
    @if (paginate()) { <app-list-pagination [page]="pager.page()" [total]="pager.total()" (pageChange)="pager.go($event)" /> }`,
})
export class PagedReportTable {
  readonly title = input('Tabla del reporte');
  readonly columns = input<string[]>([]);
  readonly rows = input<(string | number)[][]>([]);
  readonly paginate = input(true);
  readonly resetKey = input('');
  readonly pager = createListPagination(() => this.rows(), () => this.resetKey());
}
