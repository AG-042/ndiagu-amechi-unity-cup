from ..models import Match


def standings(teams, matches):
    rows = {team.pk: dict(id=team.pk, team=team.name, played=0, won=0, drawn=0, lost=0, gf=0, ga=0, gd=0, points=0) for team in teams}
    for match in matches:
        revision = match.approved_revision
        if match.stage != Match.Stage.GROUP or match.status != "finished" or not revision or revision.state != "approved":
            continue
        if match.home_id not in rows or match.away_id not in rows:
            continue
        for row, gf, ga in ((rows[match.home_id], revision.home_score, revision.away_score), (rows[match.away_id], revision.away_score, revision.home_score)):
            row["played"] += 1
            row["gf"] += gf
            row["ga"] += ga
            row["gd"] += gf - ga
            row["won"] += int(gf > ga)
            row["drawn"] += int(gf == ga)
            row["lost"] += int(gf < ga)
            row["points"] += 3 if gf > ga else 1 if gf == ga else 0
    return {group: sorted([rows[t.pk] for t in teams if t.group == group], key=lambda r: (-r["points"], -r["gd"], -r["gf"], r["team"].casefold())) for group in ("A", "B")}
