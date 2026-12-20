/** A TokenSource for controller tests: each request answers with the next queued result (T-5-05). */
import type { TokenGrant, TokenSource } from '../../src/sync/controller';

export type FakeTokens = TokenSource & {
  readonly calls: string[];
  /** The next request resolves with this grant (or this pending grant) or rejects with this error (default: a fresh
   * 1-hour token). */
  next(result: TokenGrant | Error | Promise<TokenGrant>): void;
};

export function createFakeTokens(): FakeTokens {
  const calls: string[] = [];
  const queue: (TokenGrant | Error | Promise<TokenGrant>)[] = [];
  let n = 0;
  return {
    calls,
    next(result) {
      queue.push(result);
    },
    preload() {
      calls.push('preload');
    },
    request(prompt) {
      calls.push(`request ${prompt}`);
      n += 1;
      const result = queue.shift() ?? { accessToken: `token-${String(n)}`, expiresInSeconds: 3600 };
      if (result instanceof Promise) return result;
      return result instanceof Error ? Promise.reject(result) : Promise.resolve(result);
    },
    revoke(accessToken) {
      calls.push(`revoke ${accessToken}`);
      return Promise.resolve();
    },
  };
}
