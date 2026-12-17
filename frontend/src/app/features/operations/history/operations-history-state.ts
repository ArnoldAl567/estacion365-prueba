import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { ORDER_STATUSES, OrderStatus, StaffOrder, staffOrderMethod } from '../../../models/operations.models';
import { operationsErrorMessage } from '../shared/operations-errors';
@Injectable()
export class OperationsHistoryState {
  constructor() { inject(DestroyRef).onDestroy(() => this.invalidateRequests()); }
  private readonly api = inject(LocalOperationsApi);
  readonly error = signal('');
  readonly statuses = ORDER_STATUSES;
  readonly staffOrderMethod = staffOrderMethod;
  readonly history = signal<StaffOrder[]>([]);
  readonly historyLoading = signal(false);
  readonly pagination = signal({ page: 1, lastPage: 1, total: 0 });
  private appliedHistory = { search: '', from: '', to: '', status: '', method: '', table: '' };
  readonly historyTables = signal<string[]>([]);
  readonly historyFilterError = signal('');
  historyFrom = this.historyDay(-6);
  historyTo = this.historyDay();
  historyPreset: string = 'week';
  historyStatus = '';
  historyMethod = '';
  historyTable = '';
  historySearch = '';
  private historyRequest = 0;
  searchHistory(): void {
    this.historyFilterError.set('');
    if (this.historyFrom && this.historyTo && this.historyFrom > this.historyTo) {
      this.historyFilterError.set('La fecha Hasta debe ser igual o posterior a Desde.');
      return;
    }
    this.appliedHistory = { search: this.historySearch.trim(), from: this.historyFrom, to: this.historyTo,
      status: this.historyStatus, method: this.historyMethod, table: this.historyMethod === 'table' ? this.historyTable : '' };
    void this.loadHistory();
  }
  setHistoryRange(range: 'today' | 'yesterday' | 'week' | 'month' | 'all'): void {
    const today = this.historyDay();
    this.historyPreset = range;
    this.historyFrom = range === 'all' ? '' : range === 'week' ? this.historyDay(-6) : range === 'month' ? today.slice(0, 8) + '01' : range === 'yesterday' ? this.historyDay(-1) : today;
    this.historyTo = range === 'all' ? '' : range === 'yesterday' ? this.historyDay(-1) : today;
    this.searchHistory();
  }
  clearHistoryFilters(): void {
    this.historySearch = '';
    this.historyStatus = '';
    this.historyMethod = '';
    this.historyTable = '';
    this.setHistoryRange('all');
  }
  private historyDay(offset = 0): string {
    const parts = new Intl.DateTimeFormat('en', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const part = (key: string) => Number(parts.find(entry => entry.type === key)!.value);
    return new Date(Date.UTC(part('year'), part('month') - 1, part('day') + offset)).toISOString().slice(0, 10);
  }
  async loadHistory(page = 1): Promise<void> {
    const request = ++this.historyRequest;
    this.historyLoading.set(true);
    this.error.set('');
    try {
      const { search, ...filters } = this.appliedHistory;
      const result = await this.api.history('', search, page, filters);
      if (request !== this.historyRequest)
        return;
      this.history.set(result.orders);
      this.pagination.set(result.pagination);
      if (result.tables)
        this.historyTables.set(result.tables);
    }
    catch (error) {
      if (request === this.historyRequest)
        this.error.set(operationsErrorMessage(error));
    }
    finally {
      if (request === this.historyRequest)
        this.historyLoading.set(false);
    }
  }
  statusLabel(status: OrderStatus): string {
    return this.statuses.find((option) => option.id === status)?.label ?? status;
  }
  invalidateRequests(): void { this.historyRequest++; }
  reset(): void {
    this.invalidateRequests();
    this.history.set([]);
    this.historyTables.set([]);
    this.pagination.set({ page: 1, lastPage: 1, total: 0 });
    this.historyLoading.set(false);
    this.error.set('');
    this.historyFilterError.set('');
    this.historySearch = '';
    this.historyStatus = '';
    this.historyMethod = '';
    this.historyTable = '';
    this.historyPreset = 'week';
    this.historyFrom = this.historyDay(-6);
    this.historyTo = this.historyDay();
    this.appliedHistory = { search: '', from: '', to: '', status: '', method: '', table: '' };
  }
}
