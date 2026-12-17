import { computed, linkedSignal } from '@angular/core';

export function createListPagination<T>(source: () => readonly T[], resetKey: () => unknown = () => null) {
  const requested = linkedSignal({ source: resetKey, computation: () => 1 });
  const total = computed(() => source().length);
  const lastPage = computed(() => Math.max(1, Math.ceil(total() / 10)));
  const page = computed(() => Math.max(1, Math.min(requested(), lastPage())));
  const rows = computed(() => source().slice((page() - 1) * 10, page() * 10));
  return { total, lastPage, page, rows, go: (value: number) => requested.set(value) };
}
