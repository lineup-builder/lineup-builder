"""Parse a Virtius "NCAA Men's Gymnastics Score Sheet" (dual meet) into JSON.

Page 1 of the PDF lists every routine for both teams side by side:

    # Name  Diff.  Exec.  E1  E2  ND  SB  Score  | # Name  Diff. ...
    FX Score: 52.500   Running Score: 52.500     | FX Score: 52.250 ...

ND (neutral deductions) and SB (stick bonus) are optional columns, so when
only one is present it is identified arithmetically:
    score = D + E - ND + SB

Lineup positions 1-4 count toward the team score; per NCAA rules any extra
all-around athlete competes at the end of the lineup (position 5+).

Usage:
    pdftotext -layout -f 1 -l 1 meet.pdf meet.txt
    python3 parse_virtius.py meet.txt > meet.json
"""

from __future__ import annotations

import json
import re
import sys

EVENT_CODES = {"FX": "FX", "PH": "PH", "SR": "SR", "VT": "VT", "PB": "PB", "HB": "HB"}
ROUTINE_RE = re.compile(
    r"(?P<pos>\d)\s+(?P<name>[A-Za-z][A-Za-z.'\- ]+?)\s+"
    r"(?P<d>\d{1,2}\.\d)\s+(?P<e>\d{1,2}\.\d{3})\s+"
    r"(?P<e1>\d{1,2}\.\d)\s+(?P<e2>\d{1,2}\.\d)"
    r"(?P<extra>(?:\s+\d\.\d)*)\s+(?P<score>\d{1,2}\.\d{3})"
)
EVENT_TOTAL_RE = re.compile(r"\b(FX|PH|SR|VT|PB|HB) Score:\s+(\d+\.\d{3})")
HEADER_RE = re.compile(r"Home:\s+(.+?)\s{2,}Visitor:\s+(.+)$")
DATE_RE = re.compile(r"Date:\s+(\d{1,2})/(\d{1,2})/(\d{4})")
LOCATION_RE = re.compile(r"Location:\s+(.+?)\s{2,}")
EPS = 0.0015


def split_extras(d: float, e: float, score: float, extras: list[float]) -> tuple[float, float]:
    """Return (neutral_deductions, stick_bonus) from the optional ND/SB columns."""
    base = d + e
    if not extras:
        if abs(base - score) > EPS:
            raise ValueError(f"D+E {base} != score {score}")
        return 0.0, 0.0
    if len(extras) == 2:
        nd, sb = extras
        if abs(base - nd + sb - score) > EPS:
            raise ValueError(f"D+E-ND+SB mismatch for score {score}")
        return nd, sb
    (x,) = extras
    if abs(base + x - score) <= EPS:
        return 0.0, x
    if abs(base - x - score) <= EPS:
        return x, 0.0
    raise ValueError(f"Cannot place extra {x}: D+E={base}, score={score}")


def parse(path: str) -> dict:
    lines = open(path, encoding="utf-8").read().splitlines()
    meet: dict = {"routines": [], "event_totals": {"home": {}, "visitor": {}}}
    split_col: int | None = None
    block: list[dict] = []

    for line in lines:
        if (m := HEADER_RE.search(line)) and "home" not in meet:
            meet["home"], meet["visitor"] = m.group(1).strip(), m.group(2).strip()
            split_col = line.index("Visitor:") - 5
            continue
        if (m := DATE_RE.search(line)) and "date" not in meet:
            mo, day, yr = m.groups()
            meet["date"] = f"{yr}-{int(mo):02d}-{int(day):02d}"
            if (loc := LOCATION_RE.search(line + "  ")):
                meet["location"] = loc.group(1).strip()
            continue
        if split_col is None:
            continue

        for m in ROUTINE_RE.finditer(line):
            side = "home" if m.start() < split_col else "visitor"
            d, e, score = float(m["d"]), float(m["e"]), float(m["score"])
            extras = [float(x) for x in m["extra"].split()]
            nd, sb = split_extras(d, e, score, extras)
            block.append({
                "team": meet[side],
                "side": side,
                "position": int(m["pos"]),
                "athlete": m["name"].strip(),
                "d_score": d,
                "e_score": e,
                "judge_deductions": [float(m["e1"]), float(m["e2"])],
                "neutral_deductions": nd,
                "stick_bonus": sb,
                "final_score": score,
            })

        totals = list(EVENT_TOTAL_RE.finditer(line))
        if totals:
            event = EVENT_CODES[totals[0].group(1)]
            for t in totals:
                side = "home" if t.start() < split_col else "visitor"
                meet["event_totals"][side][event] = float(t.group(2))
            for r in block:
                r["event"] = event
                r["status"] = "counted" if r["position"] <= 4 else "aa_extra"
            meet["routines"].extend(block)
            block = []
            if event == "HB":
                break  # page 1 done; later pages repeat the same data

    validate(meet)
    return meet


def validate(meet: dict) -> None:
    """Counted routines must add up to the event totals on the sheet."""
    for side in ("home", "visitor"):
        for event, total in meet["event_totals"][side].items():
            counted = sum(
                r["final_score"] for r in meet["routines"]
                if r["side"] == side and r["event"] == event and r["status"] == "counted"
            )
            if abs(counted - total) > EPS * 4:
                raise ValueError(f"{side} {event}: counted {counted:.3f} != total {total}")


if __name__ == "__main__":
    json.dump(parse(sys.argv[1]), sys.stdout, indent=2)
