import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overviewMatches, kickoffLabel, nextWatMidnight, watDayStart, publicLiveScore } from '../lib/tournament.ts';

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

test('official result holds until 23:00 UTC (midnight in Lagos)', () => {
  const official = match(11, '2026-12-20T15:00:00Z', [0, 0]);
  const next = match(12, '2026-12-21T15:00:00Z');
  assert.equal(overviewMatches([next, official], Date.parse('2026-12-20T22:59:59.999Z')).featured, official);
  assert.equal(overviewMatches([next, official], Date.parse('2026-12-20T23:00:00Z')).featured, next);
});
test('today’s fixture remains featured while its official score is pending', () => {
  const today = match(11, '2026-12-20T15:00:00Z');
  const future = match(12, '2026-12-22T15:00:00Z');
  const view = overviewMatches([future, today], Date.parse('2026-12-20T19:00:00Z'));
  assert.equal(view.featured, today);
  assert.equal(view.featured.score, null);
  assert.equal(view.results.length, 0);
});
test('postponed and cancelled matches do not block the next fixture', () => {
  const future = match(12, '2026-12-22T15:00:00Z');
  const blocked = ['postponed', 'cancelled'].map((status, i) => ({ ...match(i+1, '2026-12-20T15:00:00Z'), status }));
  assert.equal(overviewMatches([...blocked, future], Date.parse('2026-12-20T19:00:00Z')).featured, future);
});
test('WAT midnight rollover handles the new year', () => {
  const before = Date.parse('2026-12-31T22:59:59Z');
  assert.equal(nextWatMidnight(before), Date.parse('2026-12-31T23:00:00Z'));
  const after = Date.parse('2026-12-31T23:00:00Z');
  assert.equal(watDayStart(after), after);
  assert.equal(nextWatMidnight(after), Date.parse('2027-01-01T23:00:00Z'));
});

test('organizer-started live score is featured, without becoming an official result', () => {
  const live = { ...match(8, '2026-12-20T15:00:00Z'), is_live: true, live_score: [0, 0] };
  const official = match(9, '2026-12-20T12:00:00Z', [2, 1]);
  const next = match(10, '2026-12-21T15:00:00Z');
  const view = overviewMatches([next, official, live], Date.parse('2026-12-20T19:00:00Z'));
  assert.equal(view.featured, live);
  assert.deepEqual(publicLiveScore(live), [0, 0]);
  assert.deepEqual(view.results, [official]);
});
test('official publication, postponement and cancellation suppress live scores', () => {
  const live = { ...match(8, '2026-12-20T15:00:00Z'), is_live: true, live_score: [1, 0] };
  assert.equal(publicLiveScore({ ...live, score: [2, 1] }), null);
  for (const status of ['postponed', 'cancelled', 'finished']) assert.equal(publicLiveScore({ ...live, status }), null);
  assert.equal(publicLiveScore({ ...live, live_score: [-1, 1] }), null);
});

import { groupStageComplete, knockoutWinnerIndex } from '../lib/tournament.ts';

test('home keeps standings until all six group fixtures have official results', () => {
  const games = Array.from({length:6}, (_, i) => ({ ...match(i, null, [1,1]), status:'finished' }));
  assert.equal(groupStageComplete(games), true);
  assert.equal(groupStageComplete(games.slice(0,5)), false);
  assert.equal(groupStageComplete([...games.slice(0,5), {...games[5], score:null, is_live:true, live_score:[1,1]}]), false);
  assert.equal(groupStageComplete([...games, {...match(10,null),stage:'Semifinal'}]), true);
});
test('bracket winner is official only, with shootout separate from match score', () => {
  const semi = {...match(7,null),stage:'Semifinal'};
  assert.equal(knockoutWinnerIndex({...semi,is_live:true,live_score:[3,0]}),null);
  assert.equal(knockoutWinnerIndex({...semi,score:[2,1],status:'finished'}),0);
  assert.equal(knockoutWinnerIndex({...semi,score:[1,1],status:'finished'}),null);
  assert.equal(knockoutWinnerIndex({...semi,score:[1,1],status:'finished',shootout_score:[3,4]}),1);
});

test('the grand final replaces the third-place result on the same matchday', () => {
  const third = {...match(10,'2027-01-01T13:00:00Z',[2,1]),stage:'Third place'};
  const final = {...match(11,'2027-01-01T15:00:00Z'),stage:'Final'};
  const view = overviewMatches([third,final],Date.parse('2027-01-01T14:50:00Z'));
  assert.equal(view.featured,final);
  assert.deepEqual(view.results,[third]);
});


test('feature the final after the last semifinal matchday, except for a live third-place match', () => {
  const semi1 = {...match(7,'2026-12-28T15:00:00Z',[3,0]),stage:'Semifinal',status:'finished'};
  const semi2 = {...match(8,'2026-12-29T15:00:00Z',[0,0]),stage:'Semifinal',status:'finished',shootout_score:[5,4]};
  const third = {...match(10,'2027-01-01T13:00:00Z'),stage:'Third place',status:'scheduled'};
  const final = {...match(9,'2027-01-01T15:00:00Z'),stage:'Final',status:'scheduled'};
  const fixtures = [semi1,semi2,third,final];
  assert.equal(overviewMatches(fixtures,Date.parse('2026-12-29T22:59:59.999Z')).featured,semi2);
  assert.equal(overviewMatches(fixtures,Date.parse('2026-12-29T23:00:00Z')).featured,final);
  assert.equal(overviewMatches(fixtures,Date.parse('2027-01-01T13:02:00Z')).featured,final);
  const liveThird = {...third,is_live:true,live_score:[0,0]};
  assert.equal(overviewMatches([semi1,semi2,liveThird,final],Date.parse('2027-01-01T13:05:00Z')).featured,liveThird);
  const finishedThird = {...third,score:[1,0],status:'finished'};
  assert.equal(overviewMatches([semi1,semi2,finishedThird,final],Date.parse('2027-01-01T14:45:00Z')).featured,final);
  const liveFinal = {...final,is_live:true,live_score:[0,0]};
  assert.equal(overviewMatches([semi1,semi2,finishedThird,liveFinal],Date.parse('2027-01-01T15:05:00Z')).featured,liveFinal);
  assert.equal(overviewMatches([semi1,semi2,liveThird,liveFinal],Date.parse('2027-01-01T15:05:00Z')).featured,liveFinal);
  const finishedFinal = {...final,score:[0,0],status:'finished',shootout_score:[4,3]};
  assert.equal(overviewMatches([semi1,semi2,finishedThird,finishedFinal],Date.parse('2027-01-01T17:00:00Z')).featured,finishedFinal);
});
