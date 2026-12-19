import test from "node:test";
import assert from "node:assert/strict";
import { getTeamRosterLinks, teamRosterHref } from "../lib/tournament.ts";

const links = getTeamRosterLinks({ slug: "summer/cup", teams: [
  { id: 1, name: "Synthetic Club", sponsor: "", group: "A" },
] });

test("a roster link is tied to registration and the current edition", () => {
  assert.equal(teamRosterHref(links, "Synthetic Club", 1), "/editions/summer%2Fcup/teams/1");
  assert.equal(teamRosterHref(links, "Earlier display name", 1), "/editions/summer%2Fcup/teams/1");
  assert.equal(teamRosterHref(links, "Synthetic Club"), "/editions/summer%2Fcup/teams/1");
});
test("unassigned placeholders and unknown teams never link", () => {
  assert.equal(teamRosterHref(links, "Winner Group A", null), undefined);
  assert.equal(teamRosterHref(links, "Winner Group A"), undefined);
  assert.equal(teamRosterHref(links, "Synthetic Club", null), undefined);
  assert.equal(teamRosterHref(links, "Synthetic Club", 9), undefined);
  assert.equal(teamRosterHref(links, "toString"), undefined);
});
