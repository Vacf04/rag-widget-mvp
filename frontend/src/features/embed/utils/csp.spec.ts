import { describe, expect, it } from 'vitest';
import { buildFrameAncestorsCsp } from '@/features/embed/utils/csp';

describe('buildFrameAncestorsCsp', () => {
  it("returns frame-ancestors 'none' when allowedOrigins is empty", () => {
    expect(buildFrameAncestorsCsp([])).toBe("frame-ancestors 'none'");
  });

  it('joins valid origins separated by spaces', () => {
    expect(
      buildFrameAncestorsCsp(['https://a.com', 'http://localhost:3000']),
    ).toBe('frame-ancestors https://a.com http://localhost:3000');
  });

  it("trims whitespace, ignores blank entries, and falls back to 'none' when none remain", () => {
    expect(
      buildFrameAncestorsCsp([
        '  https://a.com  ',
        '',
        '   ',
        'https://a.com',
        'https://b.com',
      ]),
    ).toBe('frame-ancestors https://a.com https://b.com');

    expect(buildFrameAncestorsCsp(['', '   '])).toBe("frame-ancestors 'none'");
  });
});
