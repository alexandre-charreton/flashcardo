/** Shows the page from its top whenever `step` changes, and on the first render. A session swaps its cards and questions
 *  in place, so the browser would keep the last scroll position while the next question's time runs. */
import { useLayoutEffect } from 'react';

export function useScrollToTop(step: string | number): void {
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0;
  }, [step]);
}
