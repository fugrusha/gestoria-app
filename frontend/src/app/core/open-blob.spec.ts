import { vi } from 'vitest';
import { openBlobInNewTab, REVOKE_AFTER_MS } from './open-blob';

describe('openBlobInNewTab', () => {
  const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pdf-1');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('opens the object URL in a new tab and revokes it later, not while the tab loads', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);

    expect(openBlobInNewTab(blob)).toBe(true);

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(open).toHaveBeenCalledWith('blob:pdf-1', '_blank');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REVOKE_AFTER_MS);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pdf-1');
  });

  it('reports a blocked pop-up and frees the URL at once', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);

    expect(openBlobInNewTab(blob)).toBe(false);

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pdf-1');
  });
});
