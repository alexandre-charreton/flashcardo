/** Paged item list of one category (and lesson) from the repository: first page on change, then "Show more". */
import { useCallback, useEffect, useState } from 'react';
import type { Item } from '../domain/items';
import { useRepository } from './appContext';
import { PAGE_SIZE } from './itemText';

export type ItemPagesState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly total: number; readonly items: readonly Item[]; readonly loadingMore: boolean }
  | { readonly status: 'error'; readonly message: string };

/** A state and the query it answers: a state of another query counts as loading, and late results are dropped. */
interface Keyed {
  readonly key: string;
  readonly state: ItemPagesState;
}

const LOADING: ItemPagesState = { status: 'loading' };
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function useItemPages(
  category: 'kana' | 'kanji' | 'lesson',
  lesson: number | undefined,
): { readonly state: ItemPagesState; readonly showMore: () => void } {
  const repository = useRepository();
  const key = `${category}|${lesson ?? ''}`;
  const [result, setResult] = useState<Keyed>({ key: '', state: LOADING });

  useEffect(() => {
    let active = true;
    Promise.all([
      repository.countItems(category, lesson),
      repository.listItems({ category, lesson, offset: 0, limit: PAGE_SIZE }),
    ]).then(
      ([total, items]) => {
        if (active) setResult({ key, state: { status: 'ready', total, items, loadingMore: false } });
      },
      (error: unknown) => {
        if (active) setResult({ key, state: { status: 'error', message: messageOf(error) } });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, category, lesson, key]);

  const state = result.key === key ? result.state : LOADING;

  const showMore = useCallback((): void => {
    if (state.status !== 'ready' || state.loadingMore) return;
    const offset = state.items.length;
    /** Applies `next` only while the list is still this query's, `offset` items long. */
    const update = (next: (current: Extract<ItemPagesState, { status: 'ready' }>) => ItemPagesState): void => {
      setResult((prev) =>
        prev.key === key && prev.state.status === 'ready' && prev.state.items.length === offset
          ? { key, state: next(prev.state) }
          : prev,
      );
    };
    update((current) => ({ ...current, loadingMore: true }));
    repository.listItems({ category, lesson, offset, limit: PAGE_SIZE }).then(
      (page) => {
        update((current) => ({ ...current, items: [...current.items, ...page], loadingMore: false }));
      },
      (error: unknown) => {
        update(() => ({ status: 'error', message: messageOf(error) }));
      },
    );
  }, [repository, category, lesson, key, state]);

  return { state, showMore };
}
