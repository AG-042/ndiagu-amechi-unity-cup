import assert from 'node:assert/strict';
import { test } from 'node:test';
import { developerContactLinks } from '../lib/developer-contact.ts';

test('links open mail and WhatsApp with a referral message but do not send it', () => {
  const links = developerContactLinks('dev@example.com', '+234 900 000 0000');
  assert.ok(links);
  assert.match(links.email, /^mailto:dev@example.com\?subject=/);
  assert.match(links.whatsapp, /^https:\/\/wa.me\/2349000000000\?text=/);
  for (const value of Object.values(links)) assert.match(decodeURIComponent(value), /Ndiagu Amechi Unity Cup/);
});

test('missing or invalid contact configuration hides links', () => {
  assert.equal(developerContactLinks(), null);
  assert.equal(developerContactLinks('dev@example.com', 'not a number'), null);
  assert.equal(developerContactLinks('bad\naddress@example.com', '+2349000000000'), null);
});
