import assert from "node:assert/strict";
import test from "node:test";
import { getTeamCrest } from "../lib/team-crests.ts";

test("the six named teams have distinct, consistent crests", () => {
  const teams = ["Mrs. Nwamaka Agah", "Chief Mario", "Edu China", "JP Nnamchi", "Yougos", "Nonny FG"];
  const crests = teams.map(getTeamCrest);
  assert.equal(new Set(crests.map((crest) => crest.ink)).size, 6);
  assert.deepEqual(crests.map((crest) => crest.initials), ["NA", "CM", "EC", "JP", "YG", "NF"]);
  assert.deepEqual(getTeamCrest("Late Mrs. Nwamaka Agah"), crests[0]);
});
test("unknown teams and knockout placeholders have safe fallbacks", () => {
  assert.equal(getTeamCrest("New Club").initials, "NC");
  assert.equal(getTeamCrest("Winner Group A").initials, "·");
  assert.equal(getTeamCrest("TBD").initials, "·");
});
