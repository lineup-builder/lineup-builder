"""Parse the "2026 MEET-BY-MEET RESULTS" table from a GymStats recap.

For each team meet the table gives the team score, the six event totals and
the four counting routines per event as "Surname - score" (plus all-around
scores). That tells us which routines counted and which were extra
all-around routines.

Usage:
    pdftotext -layout 2026-GymStats.pdf gymstats.txt
    python3 parse_gymstats_meets.py gymstats.txt > gymstats_meets.json
"""

from __future__ import annotations

import json
import re
import sys

MONTHS = {"Jan": 1, "Feb": 2, "March": 3, "April": 4, "Mar": 3, "Apr": 4}
DATE_RE = re.compile(r"\b(Jan|Feb|March|Mar|April|Apr)\.?\s+(\d{1,2})\b")
TOTALS_RE = re.compile(r"(\d{3}\.\d{2,3})\s+((?:\d{2}\.\d{2,3}\s*){6})")
PAIR_RE = re.compile(r"([A-Z][A-Za-z']+(?: Lam)?)\s*-\s*(\d{1,2}\.\d{1,3})\b")
EVENTS = ["FX", "PH", "SR", "VT", "PB", "HB"]


def parse(path: str, year: int = 2026) -> list[dict]:
    text = open(path, encoding="utf-8").read()
    start = text.index("MEET-BY-MEET RESULTS")
    end = text.index("Team Rankings", start)
    section = text[start:end]

    # Blocks start at each "MEET/OPPONENT" header line (the DATE label may be
    # on the line above it).
    headers = [m.start() for m in re.finditer(r"MEET/OPPONENT", section)]
    meets = []
    for i, h in enumerate(headers):
        block = section[h : headers[i + 1] if i + 1 < len(headers) else len(section)]
        # drop the next block's "DATE" label if it trails this block
        block = re.sub(r"\n\s*DATE\s*$", "", block.rstrip())
        date_m = DATE_RE.search(block)
        totals_m = TOTALS_RE.search(block)
        if not date_m or not totals_m:
            raise ValueError(f"Could not parse meet block:\n{block[:300]}")
        month, day = MONTHS[date_m.group(1)], int(date_m.group(2))
        event_totals = [float(x) for x in totals_m.group(2).split()]
        pairs = [
            (name, float(score))
            for name, score in PAIR_RE.findall(block[totals_m.end():])
        ]
        meets.append({
            "date": f"{year}-{month:02d}-{day:02d}",
            "team_score": float(totals_m.group(1)),
            "event_totals": dict(zip(EVENTS, event_totals)),
            # routine scores are < 20; all-around scores are > 60
            "counting": [{"surname": n, "score": s} for n, s in pairs if s < 20],
            "all_around": [{"surname": n, "score": s} for n, s in pairs if s > 60],
        })
    return meets


if __name__ == "__main__":
    json.dump(parse(sys.argv[1]), sys.stdout, indent=2)
