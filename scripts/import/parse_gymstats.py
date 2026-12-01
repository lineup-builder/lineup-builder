"""Parse a Navy "GymStats" season recap PDF into JSON.

The recap is a two-column layout: per athlete, a header line
(name, class, hometown), a career-high line, then for each meet a score line
(meet name + FX/PH/SR/V/PB/HB/AA scores) followed by a rank line (places,
optionally with a meet-name continuation such as "Team/AA Final").

Only final scores are available in this format (no D/E breakdown).

Usage:
    pdftotext -bbox 2026-GymStats.pdf gymstats.bbox.html
    python3 parse_gymstats.py gymstats.bbox.html > gymstats.json
"""

from __future__ import annotations

import html
import json
import re
import sys
from dataclasses import dataclass, field

EVENTS = ["FX", "PH", "SR", "VT", "PB", "HB", "AA"]
HEADER_TOKENS = ["FX", "PH", "SR", "V", "PB", "HB", "AA"]
CLASSES = {"Freshman": 4, "Sophomore": 3, "Junior": 2, "Senior": 1}
WORD_RE = re.compile(
    r'xMin="([\d.]+)" yMin="[\d.]+" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<'
)
SCORE_RE = re.compile(r"^\d{1,2}\.\d{1,3}$")
RANK_RE = re.compile(r"^(t-)?\d+(st|nd|rd|th|at)$")
COLUMN_SPLIT_X = 305.0
LINE_TOLERANCE = 2.5


@dataclass
class Word:
    x: float
    x_max: float
    y: float  # baseline (yMax); small-caps fragments share it
    text: str


@dataclass
class Athlete:
    name: str
    class_year: str
    hometown: str
    results: list[dict] = field(default_factory=list)


def group_lines(words: list[Word]) -> list[list[Word]]:
    lines: list[list[Word]] = []
    for w in sorted(words, key=lambda w: (w.y, w.x)):
        if lines and abs(lines[-1][0].y - w.y) <= LINE_TOLERANCE:
            lines[-1].append(w)
        else:
            lines.append([w])
    return [merge_fragments(sorted(line, key=lambda w: w.x)) for line in lines]


def merge_fragments(line: list[Word]) -> list[Word]:
    """Join small-caps pieces such as "S" + "aran" that touch horizontally."""
    merged: list[Word] = []
    for w in line:
        if merged and w.x - merged[-1].x_max < 0.3:
            last = merged[-1]
            merged[-1] = Word(last.x, w.x_max, last.y, last.text + w.text)
        else:
            merged.append(w)
    # Some words carry embedded tabs ("Senior\t\tGrimesland,"): split them.
    split: list[Word] = []
    for w in merged:
        parts = w.text.split()
        for i, part in enumerate(parts):
            split.append(Word(w.x + i * 0.01, w.x_max, w.y, part))
    return split


def nearest_event(x: float, header_x: list[float]) -> int:
    return min(range(len(header_x)), key=lambda i: abs(header_x[i] - x))


def parse_column(lines: list[list[Word]], athletes: list[Athlete]) -> None:
    current: Athlete | None = None
    header_x: list[float] | None = None
    pending: dict | None = None

    for line in lines:
        texts = [w.text for w in line]
        if not texts:
            continue
        if texts[0] == "2026" and "NAVY" in texts:
            continue  # page title

        class_idx = next((i for i, t in enumerate(texts) if t in CLASSES), None)
        if class_idx is not None and class_idx > 0:
            current = Athlete(
                name=" ".join(texts[:class_idx]),
                class_year=texts[class_idx],
                hometown=" ".join(texts[class_idx + 1 :]),
            )
            athletes.append(current)
            header_x, pending = None, None
            continue

        if current is None:
            continue

        if texts[0] == "Meet" and "FX" in texts:
            header_x = [w.x for w in line if w.text in HEADER_TOKENS]
            if len(header_x) != 7:
                raise ValueError(f"Bad header for {current.name}: {texts}")
            continue

        if texts[0] in ("Career-High", "FX") or header_x is None:
            continue

        name_end = header_x[0] - 8
        name_words = [w.text for w in line if w.x < name_end and not SCORE_RE.match(w.text)]
        values = [w for w in line if SCORE_RE.match(w.text) or w.text in ("---", "--")]
        ranks = [w for w in line if RANK_RE.match(w.text)]

        if values and any(SCORE_RE.match(v.text) for v in values):
            scores = {}
            for v in values:
                if SCORE_RE.match(v.text):
                    ev = EVENTS[nearest_event(v.x, header_x)]
                    scores[ev] = float(v.text)
            pending = {"meet": " ".join(name_words), "scores": scores, "places": {}}
            current.results.append(pending)
        elif pending is not None and (ranks or name_words):
            if name_words:
                pending["meet"] = f"{pending['meet']} {' '.join(name_words)}".strip()
            for r in ranks:
                ev = EVENTS[nearest_event(r.x, header_x)]
                pending["places"][ev] = r.text
            pending = None


def parse(path: str) -> list[dict]:
    raw = open(path, encoding="utf-8").read()
    athletes: list[Athlete] = []
    for page in raw.split("<page ")[1:]:
        words = [
            Word(float(x0), float(x1), float(y1), html.unescape(t))
            for x0, x1, y1, t in WORD_RE.findall(page)
        ]
        left = [w for w in words if w.x < COLUMN_SPLIT_X]
        right = [w for w in words if w.x >= COLUMN_SPLIT_X]
        parse_column(group_lines(left), athletes)
        parse_column(group_lines(right), athletes)
    return [a.__dict__ for a in athletes]


if __name__ == "__main__":
    json.dump(parse(sys.argv[1]), sys.stdout, indent=2)
