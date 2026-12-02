"""Parse a score sheet into JSON, picking the parser by --format.

Usage:
    python3 scripts/import/parse.py --format virtius meet.txt > meet.json
    python3 scripts/import/parse.py --format virtius-api session.json > meet.json
    python3 scripts/import/parse.py --format gymstats gymstats.bbox.html > gymstats.json
    python3 scripts/import/parse.py --format gymstats-meets gymstats.txt > gymstats_meets.json

virtius-api takes the JSON behind a Virtius share link; the others expect
pdftotext output; see the parser module's docstring for the
exact pdftotext flags.
"""

from __future__ import annotations

import argparse
import json
import sys

import parse_gymstats
import parse_gymstats_meets
import parse_virtius
import parse_virtius_api

# ponytail: Pro Score not supported yet; it records the stick bonus inside the D
# column (NCAA mods §1), so its parser must split it back out. Add with a sample sheet.
PARSERS = {
    "virtius": parse_virtius.parse,
    "virtius-api": parse_virtius_api.parse,
    "gymstats": parse_gymstats.parse,
    "gymstats-meets": parse_gymstats_meets.parse,
}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--format", required=True, choices=sorted(PARSERS))
    ap.add_argument("path", help="pdftotext output of the score sheet, or Virtius session JSON")
    args = ap.parse_args()
    json.dump(PARSERS[args.format](args.path), sys.stdout, indent=2)


if __name__ == "__main__":
    main()
