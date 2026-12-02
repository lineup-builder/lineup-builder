"""Build SQL that loads Navy's 2026 season history into Supabase.

Inputs (all under data/navy/):
  gymstats_2026.json                    season recap (final scores, places)
  gymstats_2026_meets.json              recap meet table (counting routines)
  virtius_2026-01-10_springfield.json   full scoresheet (D, E, ND, SB), from the Virtius link
  roster_2027.json                      current roster (active athletes)

Meet dates, types and team results come from the navysports.com 2026
schedule (MEETS below). The SQL is idempotent: athletes are upserted by
name; competitions and routines are upserted on their natural keys.

Usage:
    python3 scripts/import/build_navy_2026_seed.py > navy_2026_seed.sql
"""

from __future__ import annotations

import json
import re
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "data" / "navy"
# Navy's team id in Supabase (teams are identified by id; names are not unique).
TEAM_ID = "af426dc3-30e6-4b82-b102-2eba3c65b2b6"
SEASON_YEAR = 2026

# Names that differ between sources -> canonical roster name
ALIASES = {"Michael Romo": "Misha Romo"}

# recap meet label -> competition details
MEETS: dict[str, dict] = {
    "Springfield": dict(
        name="vs Springfield", date="2026-01-10", type="dual", home=True,
        opponents=["Springfield"], score=307.650, place=1,
        location="Halsey Field House, Annapolis, MD", source="virtius",
    ),
    "at West Point Open": dict(
        name="West Point Open", date="2026-01-16", type="invitational", home=False,
        opponents=[], score=302.550, place=3, notes="3rd of 6 teams",
    ),
    "Navy Open": dict(
        name="Navy Open", date="2026-01-24", type="invitational", home=True,
        opponents=[], score=309.300, place=1, notes="1st of 6 teams",
    ),
    "Army - Star Meet": dict(
        name="vs Army (Star Meet)", date="2026-02-07", type="dual", home=True,
        opponents=["Army"], score=308.200, place=1, notes="W 308.20-303.00",
    ),
    "at All-Academy": dict(
        name="All-Academy Championship", date="2026-02-13", type="tri", home=False,
        opponents=["Army", "Air Force"], score=310.150, place=1, notes="1st of 3 teams",
    ),
    "at Winter Cup": dict(
        name="Winter Cup", date="2026-02-21", type="individual", home=False,
        opponents=[], score=None, place=None,
    ),
    "at Illinois w/Greenville": dict(
        name="at Illinois / Greenville", date="2026-02-28", type="tri", home=False,
        opponents=["Illinois", "Greenville"], score=310.300, place=3, notes="3rd of 3 teams",
    ),
    "at William & Mary": dict(
        name="at William & Mary", date="2026-03-07", type="dual", home=False,
        opponents=["William & Mary"], score=308.600, place=2, notes="L 308.60-310.85",
    ),
    "at Springfield": dict(
        name="at Springfield / Temple", date="2026-03-14", type="tri", home=False,
        opponents=["Springfield", "Temple"], score=314.750, place=1,
        notes="1st of 3 teams. Virtius and recap give 314.75; navysports.com schedule lists 314.65",
    ),
    "at USAG Champs. Team/AA Final": dict(
        name="USAG Collegiate Championships - Team/AA", date="2026-03-20", type="national",
        home=False, opponents=[], score=310.750, place=3, notes="3rd of 7 teams",
    ),
    "at USAG Champs. Event Finals": dict(
        name="USAG Collegiate Championships - Event Finals", date="2026-03-21",
        type="individual", home=False, opponents=[], score=None, place=None,
    ),
    "at ECAC Champs.": dict(
        name="ECAC Championship", date="2026-04-04", type="conference", home=False,
        opponents=[], score=312.200, place=2, notes="2nd of 6 teams",
    ),
    "at NCAA Qual. Meet Session 2": dict(
        name="NCAA Championship - Qualifier Session 2", date="2026-04-17", type="national",
        home=False, opponents=[], score=306.726, place=6, notes="6th of 6 teams",
    ),
    "at NCAA Champs Event Finals": dict(
        name="NCAA Championship - Finals", date="2026-04-18", type="individual",
        home=False, opponents=[], score=None, place=None,
    ),
}
# Garrett Lawless's block lists a rings 12.6 (t-8th) under "at USAG Champs."
# with no continuation line. The recap's meet table shows "Lawless - 12.6" in
# the ECAC counting four (and not at USAG), so it is his ECAC routine.
MEET_LABEL_FIXES = {("Garrett Lawless", "at USAG Champs."): "at ECAC Champs."}

GRAD_YEAR_2026 = {"Senior": 2026, "Junior": 2027, "Sophomore": 2028, "Freshman": 2029}
GRAD_YEAR_2027 = {"Senior": 2027, "Junior": 2028, "Sophomore": 2029, "Freshman": 2030}


def q(v) -> str:
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, list):
        if not v:
            return "'{}'"
        inner = ",".join('"' + str(x).replace('"', '\\"') + '"' for x in v)
        return "'" + ("{" + inner + "}").replace("'", "''") + "'"
    return "'" + str(v).replace("'", "''") + "'"


def place(p: str | None) -> int | None:
    m = re.search(r"\d+", p or "")
    return int(m.group()) if m else None


def surname(full: str) -> str:
    return "Thurlow Lam" if full.endswith("Thurlow Lam") else full.split()[-1]


def apply_counting_status(routines: list[dict], recap_meets: list[dict]) -> None:
    """Mark routines counted / aa_extra using the recap meet table, and check
    that the counted routines add up to every official event total."""
    by_date = {m["date"]: m for m in recap_meets}
    for label, meet in MEETS.items():
        meet_routines = [r for r in routines if r["meet"] == label]
        if meet["type"] == "individual":
            for r in meet_routines:
                r["status"] = "individual"
            continue
        table = by_date[meet["date"]]
        if label != "Springfield":  # scoresheet status already set
            for r in meet_routines:
                r["status"] = "aa_extra"
            for pair in table["counting"]:
                match = [
                    r for r in meet_routines
                    if surname(r["athlete"]) == pair["surname"]
                    and abs(r["final_score"] - pair["score"]) < 0.0005
                    and r["status"] == "aa_extra"
                ]
                if not match:
                    raise SystemExit(f"{label}: no routine for {pair}")
                match[0]["status"] = "counted"
        for event, total in table["event_totals"].items():
            counted = [
                r for r in meet_routines if r["event"] == event and r["status"] == "counted"
            ]
            got = sum(r["final_score"] for r in counted)
            if len(counted) != 4 or abs(got - total) > 0.002:
                raise SystemExit(
                    f"{label} {event}: {len(counted)} counted, {got:.3f} != {total}"
                )


def main() -> None:
    recap = json.loads((DATA / "gymstats_2026.json").read_text())
    recap_meets = json.loads((DATA / "gymstats_2026_meets.json").read_text())
    sheet = json.loads((DATA / "virtius_2026-01-10_springfield.json").read_text())
    roster = json.loads((DATA / "roster_2027.json").read_text())["athletes"]

    # --- athletes ---------------------------------------------------------
    athletes: dict[str, dict] = {}
    for a in recap:
        athletes[a["name"]] = dict(
            grad_year=GRAD_YEAR_2026[a["class_year"]], hometown=a["hometown"], active=False
        )
    for a in roster:
        athletes[a["name"]] = dict(
            grad_year=GRAD_YEAR_2027[a["class_year"]], hometown=a["hometown"], active=True
        )

    # --- routines ---------------------------------------------------------
    routines: list[dict] = []
    for a in recap:
        for res in a["results"]:
            label = MEET_LABEL_FIXES.get((a["name"], res["meet"]), res["meet"])
            if label not in MEETS:
                raise SystemExit(f"Unknown meet label: {res['meet']!r}")
            if label == "Springfield":
                continue  # use the detailed scoresheet instead
            for ev, score in res["scores"].items():
                if ev == "AA":
                    continue
                routines.append(dict(
                    meet=label, athlete=a["name"], event=ev, final_score=score,
                    event_place=place(res["places"].get(ev)),
                ))

    recap_places = {
        (a["name"], ev): place(p)
        for a in recap for res in a["results"] if res["meet"] == "Springfield"
        for ev, p in res["places"].items()
    }
    for r in sheet["routines"]:
        if r["team"] != "Navy":
            continue
        name = ALIASES.get(r["athlete"], r["athlete"])
        routines.append(dict(
            meet="Springfield", athlete=name, event=r["event"],
            final_score=r["final_score"], d_score=r["d_score"], e_score=r["e_score"],
            judge_deductions=r["judge_deductions"],
            neutral_deductions=r["neutral_deductions"], stick_bonus=r["stick_bonus"],
            lineup_position=r["position"], status=r["status"],
            event_place=recap_places.get((name, r["event"])),
        ))

    apply_counting_status(routines, recap_meets)

    for r in routines:
        if r["athlete"] not in athletes:
            raise SystemExit(f"Routine for unknown athlete {r['athlete']}")

    # --- SQL --------------------------------------------------------------
    out: list[str] = ["begin;"]
    team = q(TEAM_ID)
    season = (
        f"(select id from public.seasons where team_id = {team} and year = {SEASON_YEAR})"
    )

    rows = ",\n  ".join(
        f"({q(n)}, {a['grad_year']}, {q(a['hometown'])}, {q(a['active'])})"
        for n, a in sorted(athletes.items())
    )
    out.append(f"""
insert into public.athletes (team_id, name, grad_year, hometown, is_active)
select {team}, v.name, v.grad_year, v.hometown, v.is_active
from (values
  {rows}
) as v(name, grad_year, hometown, is_active)
on conflict (team_id, name) do update
  set grad_year = excluded.grad_year,
      hometown = excluded.hometown,
      is_active = excluded.is_active;""")

    for label, m in MEETS.items():
        source = m.get("source", "gymstats")
        out.append(f"""
insert into public.competitions
  (team_id, season_id, name, date, location, meet_type, is_home, opponents,
   team_score, team_place, source, notes)
select {team}, {season}, {q(m['name'])}, {q(m['date'])}, {q(m.get('location'))},
       {q(m['type'])}, {q(m['home'])}, {q(m['opponents'])}::text[],
       {q(m['score'])}, {q(m['place'])}, {q(source)}, {q(m.get('notes'))}
where not exists (
  select 1 from public.competitions
  where team_id = {team} and name = {q(m['name'])} and date = {q(m['date'])}
);""")

    rows = ",\n  ".join(
        "(" + ", ".join([
            q(MEETS[r["meet"]]["name"]), q(MEETS[r["meet"]]["date"]), q(r["athlete"]),
            q(r["event"]), q(r["final_score"]), q(r.get("d_score")), q(r.get("e_score")),
            (q(r["judge_deductions"]) + "::numeric[]") if r.get("judge_deductions") else "null",
            q(r.get("neutral_deductions", 0.0)), q(r.get("stick_bonus", 0.0)),
            q(r.get("lineup_position")), q(r["status"]), q(r.get("event_place")),
        ]) + ")"
        for r in routines
    )
    out.append(f"""
insert into public.routines
  (team_id, competition_id, athlete_id, event, final_score, d_score, e_score,
   judge_deductions, neutral_deductions, stick_bonus, lineup_position, status,
   event_place)
select {team}, c.id, a.id, v.event::public.gym_event, v.final_score,
       v.d_score, v.e_score, v.judge_deductions, v.nd, v.sb, v.pos,
       v.status::public.routine_status, v.place
from (values
  {rows}
) as v(meet, meet_date, athlete, event, final_score, d_score, e_score,
       judge_deductions, nd, sb, pos, status, place)
join public.competitions c
  on c.team_id = {team} and c.name = v.meet and c.date = v.meet_date::date
join public.athletes a
  on a.team_id = {team} and a.name = v.athlete
on conflict (competition_id, athlete_id, event) do update
  set final_score = excluded.final_score,
      d_score = excluded.d_score,
      e_score = excluded.e_score,
      judge_deductions = excluded.judge_deductions,
      neutral_deductions = excluded.neutral_deductions,
      stick_bonus = excluded.stick_bonus,
      lineup_position = excluded.lineup_position,
      status = excluded.status,
      event_place = excluded.event_place;""")
    out.append("commit;")
    print("\n".join(out))
    import sys
    print(
        f"-- {len(athletes)} athletes, {len(MEETS)} competitions, {len(routines)} routines",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
