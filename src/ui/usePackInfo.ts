import { useEffect, useState } from 'react';
import type { PackInfo } from '../data/contentRepository';
import { useRepository } from './appContext';

export type PackInfoState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly info: PackInfo | null }
  | { readonly status: 'error'; readonly message: string };

/** Reads repository.getPackInfo() on mount. */
export function usePackInfo(): PackInfoState {
  const repository = useRepository();
  const [state, setState] = useState<PackInfoState>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    repository.getPackInfo().then(
      (info) => {
        if (active) setState({ status: 'ready', info });
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [repository]);
  return state;
}
