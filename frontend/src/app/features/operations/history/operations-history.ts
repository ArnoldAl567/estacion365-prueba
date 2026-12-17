import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StaffOrder } from '../../../models/operations.models';
import { ListPagination } from '../../../components/list-pagination/list-pagination';
import { OperationsHistoryState } from './operations-history-state';
@Component({ selector: 'app-operations-history', imports: [CurrencyPipe, DatePipe, FormsModule, ListPagination], templateUrl: './operations-history.html', styleUrl: './operations-history.scss' })
export class OperationsHistory implements OnInit, OnDestroy {
  readonly state = inject(OperationsHistoryState);
  readonly detailsRequested = output<StaffOrder>();
  ngOnInit(): void { this.state.searchHistory(); }
  ngOnDestroy(): void { this.state.invalidateRequests(); }
}
