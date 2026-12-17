import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { OperationsHistoryState } from './operations-history-state';

describe('History filters', () => {
  let history: jasmine.Spy;
  beforeEach(() => {
    history = jasmine.createSpy().and.resolveTo({ orders: [], pagination: { page: 1, lastPage: 2, total: 11 }, tables: ['M1', 'M10'] });
    TestBed.configureTestingModule({ providers: [OperationsHistoryState, { provide: LocalOperationsApi,
      useValue: { user: signal({ id: 1, role: 'admin' }), initialized: signal(true), history } }] });
  });
  it('defaults to seven Lima calendar days and preserves applied filters during pagination', async () => {
    const panel = TestBed.inject(OperationsHistoryState);
    expect(panel.historyPreset).toBe('week');
    expect((Date.parse(panel.historyTo) - Date.parse(panel.historyFrom)) / 86400000).toBe(6);
    panel.historyStatus = 'delivered'; panel.historyMethod = 'table'; panel.historyTable = 'M1'; panel.historySearch = ' Cliente ';
    panel.searchHistory(); await Promise.resolve();
    const filters = { ...history.calls.mostRecent().args[3] };
    expect(filters).toEqual(jasmine.objectContaining({ status: 'delivered', method: 'table', table: 'M1' }));
    expect(panel.historyTables()).toEqual(['M1', 'M10']);
    panel.historySearch = 'búsqueda sin aplicar'; panel.historyStatus = 'cancelled';
    await panel.loadHistory(2);
    expect(history).toHaveBeenCalledWith('', 'Cliente', 2, filters);

  });
  it('clears every filter and rejects inverted ranges without sending a request', async () => {
    const panel = TestBed.inject(OperationsHistoryState);
    panel.historyFrom = '2026-11-29'; panel.historyTo = '2026-11-28';
    panel.searchHistory(); expect(history).not.toHaveBeenCalled(); expect(panel.historyFilterError()).toContain('Hasta');
    panel.historyStatus = 'cancelled'; panel.historyMethod = 'table'; panel.historyTable = 'M10'; panel.historySearch = 'Cliente';
    panel.clearHistoryFilters(); await Promise.resolve();
    expect(history).toHaveBeenCalledWith('', '', 1, { from: '', to: '', status: '', method: '', table: '' });
    expect(panel.historyPreset).toBe('all'); expect(panel.historyFilterError()).toBe('');

  });
  it('keeps the newest result when a previous request fails after leaving the screen', async () => {
    const state = TestBed.inject(OperationsHistoryState);
    let rejectOld!: (error: Error) => void;
    history.and.returnValue(new Promise((_resolve, reject) => rejectOld = reject));
    const old = state.loadHistory();
    state.invalidateRequests();
    history.and.resolveTo({ orders: [], pagination: { page: 1, lastPage: 1, total: 0 }, tables: ['M2'] });
    await state.loadHistory();
    rejectOld(new Error('Respuesta antigua')); await old;
    expect(state.historyTables()).toEqual(['M2']);
    expect(state.error()).toBe('');
    expect(state.historyLoading()).toBeFalse();
  });
});
