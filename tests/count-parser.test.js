import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseCompactCount } from '../src/shared/facebook/count-parser.js';

describe('parseCompactCount', () => {
  const cases = [
    ['107 jt pengikut', 'id', 107_000_000, true],
    ['19,1 rb anggota', 'id', 19_100, true],
    ['Grup Publik · 8,7 rb anggota', 'id', 8_700, true],
    ['1.234 anggota', 'id', 1_234, false],
    ['1.2K followers', 'en-US', 1_200, true],
    ['3.4M followers', 'en', 3_400_000, true],
    ['1,234 members', 'en', 1_234, false],
    ['812 members', 'en', 812, false],
    ['١٫٢ ألف متابع', 'ar', 1_200, true],
    ['1,2 k abonnés', 'fr', 1_200, true],
    ['12 345 membres', 'fr', 12_345, false],
    ['1,2 Mio. Follower', 'de', 1_200_000, true],
    ['2,5 mil seguidores', 'es', 2_500, true],
  ];

  for (const [text, locale, value, compact] of cases) {
    it(`parses "${text}" (${locale})`, () => {
      assert.deepEqual(parseCompactCount(text, locale), { value, compact });
    });
  }

  it('returns null when there is no number', () => {
    assert.equal(parseCompactCount('Followers', 'en'), null);
    assert.equal(parseCompactCount(null, 'en'), null);
  });

  it('falls back to English rules for unknown locales', () => {
    assert.deepEqual(parseCompactCount('5.5K', 'xx'), { value: 5_500, compact: true });
  });
});
