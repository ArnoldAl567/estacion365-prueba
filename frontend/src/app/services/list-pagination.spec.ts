import { signal } from '@angular/core';
import { createListPagination } from './list-pagination';

describe('List pagination', () => {
  it('keeps all data and filters in the source while displaying ten entries at a time', () => {
    const source = signal(Array.from({ length: 23 }, (_, i) => i + 1));
    const filter = signal('all');
    const pager = createListPagination(() => source(), () => filter());
    expect(pager.rows()).toEqual([1,2,3,4,5,6,7,8,9,10]);
    pager.go(3); expect(pager.rows()).toEqual([21,22,23]);
    source.set([...source()]); expect(pager.page()).toBe(3);
    source.set([1,2,3]); expect(pager.page()).toBe(1);
    expect(pager.rows()).toEqual([1,2,3]);
    source.set(Array.from({ length: 23 }, (_, i) => i + 1));
    pager.go(2); filter.set('search'); expect(pager.page()).toBe(1);
    expect(source().length).toBe(23);
  });
});
