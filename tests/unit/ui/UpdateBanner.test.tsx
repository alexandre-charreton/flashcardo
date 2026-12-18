// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UpdateBanner } from '../../../src/ui/UpdateBanner';

afterEach(() => {
  cleanup();
});

describe('UpdateBanner', () => {
  it('US-1.4.2: the banner reads "Update available" and offers Update and Later', () => {
    render(<UpdateBanner updating={false} onUpdate={vi.fn()} onLater={vi.fn()} />);
    const banner = screen.getByRole('status');
    expect(banner.textContent).toContain('Update available');
    expect(banner.getAttribute('aria-live')).toBe('polite');
    const buttons = screen.getAllByRole('button').map((button) => button.textContent);
    expect(buttons).toEqual(['Update', 'Later']);
    for (const button of screen.getAllByRole('button')) expect((button as HTMLButtonElement).disabled).toBe(false);
  });

  it('US-1.4.3: tapping Update calls the update action once and disables both buttons while updating', () => {
    const onUpdate = vi.fn();
    const onLater = vi.fn();
    const { rerender } = render(<UpdateBanner updating={false} onUpdate={onUpdate} onLater={onLater} />);
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onLater).not.toHaveBeenCalled();
    rerender(<UpdateBanner updating={true} onUpdate={onUpdate} onLater={onLater} />);
    const update = screen.getByRole<HTMLButtonElement>('button', { name: 'Update' });
    const later = screen.getByRole<HTMLButtonElement>('button', { name: 'Later' });
    expect(update.disabled).toBe(true);
    expect(later.disabled).toBe(true);
    fireEvent.click(update);
    fireEvent.click(later);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onLater).not.toHaveBeenCalled();
  });

  it('US-1.4.4: tapping Later calls the later action', () => {
    const onUpdate = vi.fn();
    const onLater = vi.fn();
    render(<UpdateBanner updating={false} onUpdate={onUpdate} onLater={onLater} />);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(onLater).toHaveBeenCalledTimes(1);
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
