// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAppServices } from '../../../src/ui/appContext';

afterEach(() => {
  cleanup();
});

function ReadsServices(): React.JSX.Element {
  return <p>{useAppServices().versionLabel}</p>;
}

describe('appContext', () => {
  it('R24: a screen rendered outside <App> fails with a clear message instead of missing its services', () => {
    // React reports the thrown render error on the console; silenced so the expected error does not clutter the run.
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<ReadsServices />)).toThrow('useAppServices must be used inside <App>');
    consoleError.mockRestore();
  });
});
