// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../../src/ui/App';

afterEach(() => {
  cleanup();
});

describe('App', () => {
  it('US-1.1.1: the home page shows the title Hello Flashcardo and the version label', () => {
    render(<App versionLabel="v9.8.7" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Hello Flashcardo' })).toBeDefined();
    expect(screen.getByTestId('version-label').textContent).toBe('v9.8.7');
  });
});
