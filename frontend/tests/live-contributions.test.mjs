import test from 'node:test';
import assert from 'node:assert/strict';
import { contributionText, parseContributions } from '../lib/live-contributions.ts';

test('one name per line, with an optional multiplier, roundtrips', () => {
  const input={home:'Synthetic Scorer ×2\nAnother Player', away:'Different Club'};
  const parsed=parseContributions(input,[3,1],'Goals');
  assert.equal(parsed.error,null);
  assert.deepEqual(parsed.entries,[{side:'home',name:'Synthetic Scorer',count:2},{side:'home',name:'Another Player',count:1},{side:'away',name:'Different Club',count:1}]);
  assert.deepEqual(contributionText(parsed.entries),input);
});
test('counts are constrained by side, duplicates and invalid counts are rejected', () => {
  assert.match(parseContributions({home:'Synthetic ×2',away:''},[1,3],'Assists').error,/cannot exceed/);
  assert.match(parseContributions({home:' A Name\nA name',away:''},[3,0],'Goals').error,/once/);
  assert.match(parseContributions({home:'Name ×0',away:''},[1,0],'Goals').error,/one player/);
  assert.match(parseContributions({home:'Name ×2 ×1',away:''},[3,0],'Goals').error,/one player/);
  assert.deepEqual(parseContributions({home:'',away:''},[1,0],'Goals'),{entries:[],error:null});
});
