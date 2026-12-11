import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RouteKind } from '../src/shared/constants.js';
import { groupKeyFromUrl, parseFacebookRoute, profileKeyFromUrl } from '../src/shared/facebook/route-parser.js';

describe('parseFacebookRoute', () => {
  const cases = [
    ['https://web.facebook.com/groups/acme.builders/?_rdc=1', RouteKind.GROUP, 'acme.builders'],
    ['https://www.facebook.com/groups/111111111111111/posts/2222222222222222/', RouteKind.GROUP, '111111111111111'],
    ['https://www.facebook.com/groups/feed/', RouteKind.NONE, null],
    ['https://www.facebook.com/groups/', RouteKind.NONE, null],
    ['https://web.facebook.com/AcmeIndonesia/?brand_redir=1', RouteKind.PROFILE, 'acmeindonesia'],
    ['https://www.facebook.com/AcmeStudio/photos', RouteKind.PROFILE, 'acmestudio'],
    ['https://www.facebook.com/profile.php?id=100000000000009', RouteKind.PROFILE, '100000000000009'],
    ['https://www.facebook.com/people/Jane-Doe/100012345678901/', RouteKind.PROFILE, '100012345678901'],
    ['https://www.facebook.com/p/Acme-Studio-100064000000001/', RouteKind.PROFILE, '100064000000001'],
    ['https://www.facebook.com/', RouteKind.NONE, null],
    ['https://www.facebook.com/watch/?v=1', RouteKind.NONE, null],
    ['https://www.facebook.com/marketplace/', RouteKind.NONE, null],
    ['https://m.facebook.com/AcmeStudio', RouteKind.NONE, null],
    ['https://example.com/groups/acme', RouteKind.NONE, null],
    ['not a url', RouteKind.NONE, null],
  ];

  for (const [href, kind, key] of cases) {
    it(`classifies ${href}`, () => {
      assert.deepEqual(parseFacebookRoute(href), { kind, key });
    });
  }

  it('extracts keys from author and permalink URLs', () => {
    assert.equal(profileKeyFromUrl('https://web.facebook.com/AcmeStudio'), 'acmestudio');
    assert.equal(profileKeyFromUrl('https://web.facebook.com/groups/acme/'), null);
    assert.equal(groupKeyFromUrl('https://web.facebook.com/groups/acme.builders/posts/42/'), 'acme.builders');
  });
});
