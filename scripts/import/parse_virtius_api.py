"""Parse a Virtius share-link session into the same JSON shape as parse_virtius.py.

A share link https://scores.virti.us/?s=<id> loads its data from
https://scores.virti.us/api/session/<id> (public, undocumented: fetch only
the meets you need). Per routine it has the order, D (each judge's `start`),
E, judge deductions, neutral deductions, stick bonus (`bonus`) and final
score; `type` 0 marks an extra all-around routine that does not count.

Usage:
    curl -s https://scores.virti.us/api/session/<id> > session.json
    python3 parse.py --format virtius-api session.json > meet.json
"""

from __future__ import annotations

import json
import sys

EVENT_CODES = {"FLOOR": "FX", "HORSE": "PH", "RINGS": "SR", "VAULT": "VT", "PBARS": "PB", "BAR": "HB"}
EPS = 0.0015


def _routine(team: str, event: str, g: dict) -> dict:
    starts = {float(s["start"]) for s in g["scores"]}
    if len(starts) != 1:
        raise ValueError(f"{g['full_name']} {event}: judges disagree on D {sorted(starts)}")
    judges = sorted(g["scores"], key=lambda s: int(s["judge_number"]))
    if g["exhibition"]:
        status = "exhibition"
    else:
        status = "counted" if g["type"] == 1 else "aa_extra"
    return {
        "team": team,
        "position": g["order"],
        "athlete": g["full_name"].strip(),
        "event": event,
        "d_score": starts.pop(),
        "e_score": float(g["e_score"]),
        "judge_deductions": [float(s["score"]) for s in judges],
        "neutral_deductions": float(g["neutral"] or 0),
        "stick_bonus": float(g["bonus"] or 0),
        "final_score": float(g["final_score"]),
        "status": status,
    }


def parse(path: str) -> dict:
    m = json.load(open(path, encoding="utf-8"))["meet"]
    meet: dict = {
        "name": m["name"], "date": m["meet_date"], "location": m.get("location"),
        "teams": {}, "event_totals": {}, "routines": [],
    }
    for t in m["teams"]:
        team = t["display_name"]
        meet["teams"][team] = {"score": float(t["final_score"]), "place": t["place"], "home": bool(t["home_team"])}
        meet["event_totals"][team] = {}
        for ev in t["events"]:
            code = EVENT_CODES[ev["event_name"]]
            meet["event_totals"][team][code] = float(ev["event_score"])
            # ponytail: empty placeholder slots (no gymnast, no scores) appear in some lineups
            meet["routines"].extend(_routine(team, code, g) for g in ev["gymnasts"] if g["gymnast_id"])
    validate(meet)
    return meet


def validate(meet: dict) -> None:
    """Every routine adds up, and counted routines add up to the event totals."""
    for r in meet["routines"]:
        calc = r["d_score"] + r["e_score"] - r["neutral_deductions"] + r["stick_bonus"]
        if abs(calc - r["final_score"]) > EPS:
            raise ValueError(f"{r['athlete']} {r['event']}: D+E-ND+SB={calc:.3f} != {r['final_score']}")
    for team, totals in meet["event_totals"].items():
        for event, total in totals.items():
            counted = sum(
                r["final_score"] for r in meet["routines"]
                if r["team"] == team and r["event"] == event and r["status"] == "counted"
            )
            if abs(counted - total) > EPS * 4:
                raise ValueError(f"{team} {event}: counted {counted:.3f} != total {total}")


if __name__ == "__main__":
    json.dump(parse(sys.argv[1]), sys.stdout, indent=2)
