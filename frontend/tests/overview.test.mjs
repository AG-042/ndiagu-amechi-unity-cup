import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overviewMatches, kickoffLabel } from '../lib/tournament.ts';

const now = Date.parse('2026-12-03T12:00:00Z');
const match = (id, kickoff, score = null) => ({ id, kickoff, score, stage: 'Group stage', home: 'Home', away: 'Away', venue: '' });
test('next scheduled fixture wins over results and unknown dates', () => {
  const nearest = match(2, '2026-12-04T12:00:00Z');
  assert.equal(overviewMatches([match(1, null), match(3, '2026-12-05T12:00:00Z'), nearest, match(4, '2026-12-02T12:00:00Z', [2, 1])], now).featured, nearest);
});
test('a scoreless draw is a result and the latest result is the fallback', () => {
  const draw = match(2, '2026-12-02T12:00:00Z', [0, 0]);
  const view = overviewMatches([draw, match(1, '2026-12-01T12:00:00Z', [1, 0])], now);
  assert.equal(view.featured, draw);
  assert.equal(view.fixtures.length, 0);
});
test('overdue fixtures never become live or a result; empty schedule is honest', () => {
  assert.equal(overviewMatches([match(1, '2026-12-01T12:00:00Z')], now).featured, null);
  assert.equal(overviewMatches([], now).featured, null);
});
test('unknown kickoff and WAT formatting', () => {
  assert.equal(kickoffLabel(null), 'Kickoff to be confirmed');
  assert.match(kickoffLabel('2026-12-03T12:00:00Z'), /1:00 pm WAT$/i);
});
