import { vi } from 'vitest';
import { REVOKE_AFTER_MS } from './open-blob';
import { saveBlobAs } from './save-blob';

describe('saveBlobAs', () => {
  const blob = new Blob(['xlsx'], { type: 'application/octet-stream' });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file-1');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('clicks a link to the object URL that names the file, and leaves nothing in the page', () => {
    let clicked: HTMLAnchorElement | undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      // eslint-disable-next-line @typescript-eslint/no-this-alias -- captures the clicked element for the assertions below
      clicked = this;
      expect(document.body.contains(this)).toBe(true);
    });

    saveBlobAs(blob, '2026B12345678TAcme.xlsx');

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(clicked?.getAttribute('href')).toBe('blob:file-1');
    expect(clicked?.download).toBe('2026B12345678TAcme.xlsx');
    expect(document.body.contains(clicked!)).toBe(false);
  });

  it('revokes the object URL afterwards, not while the download starts', () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    saveBlobAs(blob, 'a.xlsx');

    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REVOKE_AFTER_MS);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:file-1');
  });
});
