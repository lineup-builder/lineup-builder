"""Add D/E detail from Navy score sheets to routines already loaded from the
GymStats recap (see build_navy_2026_seed.py).

Inputs (data/navy/):
  virtius_2026-*.json       parsed text-based Virtius sheets (parse_virtius.py)
  transcribed_2026.json     hand-transcribed scanned sheets

Every routine is checked twice before any SQL is produced:
  1. D + E - ND + SB == final score
  2. final score == the recap's final score for that athlete/event/meet

Output: UPDATE statements keyed on (meet date, athlete, event).

Usage:
    python3 scripts/import/enrich_navy_2026.py > enrich.sql
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_navy_2026_seed as seed  # noqa: E402

DATA = seed.DATA
EPS = 0.0015


def load_details() -> list[dict]:
    details: list[dict] = []
    for path in sorted(DATA.glob("virtius_2026-*.json")):
        sheet = json.loads(path.read_text())
        navy_side = "home" if sheet["home"] == "Navy" else "visitor"
        for r in sheet["routines"]:
            if r["side"] != navy_side:
                continue
            details.append(dict(
                date=sheet["date"], athlete=seed.ALIASES.get(r["athlete"], r["athlete"]),
                event=r["event"], position=r["position"], d=r["d_score"], e=r["e_score"],
                judge_deductions=r["judge_deductions"], nd=r["neutral_deductions"],
                sb=r["stick_bonus"], final=r["final_score"], source=path.name,
            ))

    transcribed = json.loads((DATA / "transcribed_2026.json").read_text())
    for meet in transcribed["meets"]:
        for ev, pos, name, d, e, j1, j2, nd, sb, final in meet["rows"]:
            # ProScore lists judges' E scores; store deductions like Virtius
            judges = [round(10 - j1, 2), round(10 - j2, 2)] if meet["format"] == "proscore" else [j1, j2]
            details.append(dict(
                date=meet["date"], athlete=name, event=ev, position=pos, d=d, e=e,
                judge_deductions=judges, nd=nd, sb=sb, final=final, source=meet["source"],
            ))
    return details


def recap_finals() -> dict[tuple, float]:
    recap = json.loads((DATA / "gymstats_2026.json").read_text())
    date_by_label = {label: m["date"] for label, m in seed.MEETS.items()}
    finals = {}
    for a in recap:
        for res in a["results"]:
            label = seed.MEET_LABEL_FIXES.get((a["name"], res["meet"]), res["meet"])
            for ev, score in res["scores"].items():
                if ev != "AA":
                    finals[(date_by_label[label], a["name"], ev)] = score
    return finals


def main() -> None:
    details = load_details()
    finals = recap_finals()
    errors = []
    for r in details:
        calc = r["d"] + r["e"] - r["nd"] + r["sb"]
        if abs(calc - r["final"]) > EPS:
            errors.append(f"{r['date']} {r['athlete']} {r['event']}: D+E-ND+SB={calc:.3f} != {r['final']}")
        recap = finals.get((r["date"], r["athlete"], r["event"]))
        if recap is None or abs(recap - r["final"]) > EPS:
            errors.append(f"{r['date']} {r['athlete']} {r['event']}: sheet {r['final']} != recap {recap}")
    if errors:
        raise SystemExit("Validation failed:\n" + "\n".join(errors))

    q = seed.q
    rows = ",\n  ".join(
        f"({q(r['date'])}, {q(r['athlete'])}, {q(r['event'])}, {r['position']}, {r['d']}, "
        f"{r['e']}, {q([float(x) for x in r['judge_deductions']])}::numeric[], {r['nd']}, {r['sb']})"
        for r in details
    )
    print(f"""update public.routines r
set d_score = v.d, e_score = v.e, judge_deductions = v.jd,
    neutral_deductions = v.nd, stick_bonus = v.sb, lineup_position = v.pos
from (values
  {rows}
) as v(date, athlete, event, pos, d, e, jd, nd, sb),
  public.competitions c, public.athletes a, public.teams t
where t.name = {q(seed.TEAM)}
  and c.team_id = t.id and c.date = v.date::date
  and a.team_id = t.id and a.name = v.athlete
  and r.competition_id = c.id and r.athlete_id = a.id
  and r.event = v.event::public.gym_event;""")
    print(f"-- {len(details)} routines validated and enriched", file=sys.stderr)


if __name__ == "__main__":
    main()
