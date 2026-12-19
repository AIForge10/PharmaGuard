#!/usr/bin/env python
"""Build data/fda-snapshot/current.json from a Backfill archive capture.

Backfill's archive rows (captured via Internet Archive from FDA shortage pages) get reshaped into
the same openFDA record shape the live client returns, so the Scout's cached-snapshot code path
works without changes.

Fixes issue #37: the previous bundle (fetched live on 2026-12-16) contained no pure sodium
chloride 0.9% records, which broke the offline demo. openFDA drops resolved shortages after about
6 months and has no historical API, so we source the historical snapshot from Backfill (Apache 2.0;
see NOTICE and data/backfill-archive/NOTICE.txt).

Default: the 2024-09-21 pre-Helene snapshot, since the whole demo narrative replays Helene.

Run from inside the conda `pharmaguard` env:
    python scripts/data/fetch_fda_snapshot_from_archive.py
    python scripts/data/fetch_fda_snapshot_from_archive.py --date 2024-09-21
"""
from __future__ import annotations

import argparse
import datetime
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ARCHIVE_DIR = HERE.parent.parent / "data/backfill-archive"
OUT = HERE.parent.parent / "data/fda-snapshot/current.json"

# Drugs to include. Keep in lock-step with the formulary in src/.../formulary-match.js.
DRUGS = [
    {
        "archive_file": "iv-sodium-chloride-0-9-1000ml.json",
        "generic_name": "Sodium Chloride 0.9% Injection",
        "substance_name": ["SODIUM CHLORIDE"],
        "route": ["INTRAVENOUS"],
        "dosage_form": "Injection",
    },
    {
        "archive_file": "iv-dextrose-monohydrate.json",
        "generic_name": "Dextrose Monohydrate Injection",
        "substance_name": ["DEXTROSE MONOHYDRATE"],
        "route": ["INTRAVENOUS"],
        "dosage_form": "Injection",
    },
]

NDC_RE = re.compile(r"\(NDC\s+([0-9\-]+)\)", re.IGNORECASE)


def nearest_capture_on_or_before(captures: list[dict], iso_date: str) -> dict | None:
    """Captures are sorted ascending. Pick the latest one at or before iso_date."""
    chosen = None
    for c in captures:
        if c["captureDate"] <= iso_date:
            chosen = c
        else:
            break
    return chosen or (captures[0] if captures else None)


def iso_to_us(iso: str) -> str | None:
    """openFDA uses MM/DD/YYYY date strings."""
    try:
        y, m, d = iso.split("-")
        return f"{m}/{d}/{y}"
    except Exception:
        return None


def backfill_row_to_openfda_record(row: dict, drug: dict, capture_date: str) -> dict:
    """Shape one Backfill supplier row like one openFDA drug/shortages.json result."""
    availability_raw = row.get("availability", "unknown")
    availability_label = {
        "available":   "Available",
        "unavailable": "Unavailable",
        "disrupted":   "Disrupted",
        "resupply":    "Resupply",
    }.get(availability_raw, "Unknown")

    # openFDA "status" semantics: Current = in shortage, Resolved = no longer, To Be Discontinued = planned withdrawal.
    # Backfill rows only live inside snapshots of shortage pages, so the drug IS currently in shortage on that date.
    status = "Current"

    ndc_match = NDC_RE.search(row.get("presentation", ""))
    package_ndc = ndc_match.group(1) if ndc_match else None

    updated_us = iso_to_us(row.get("updatedAt") or capture_date)
    posted_us  = iso_to_us(capture_date)

    return {
        "status": status,
        "availability": availability_label,
        "company_name": row.get("company", ""),
        "generic_name": drug["generic_name"],
        "presentation": row.get("presentation", ""),
        "dosage_form": drug["dosage_form"],
        "update_date": updated_us,
        "initial_posting_date": posted_us,
        "package_ndc": package_ndc,
        "openfda": {
            "generic_name":   [drug["generic_name"].upper()],
            "substance_name": drug["substance_name"],
            "route":          drug["route"],
            "manufacturer_name": [row.get("company", "")] if row.get("company") else [],
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", default="2024-09-21",
                        help="Target capture date (YYYY-MM-DD). Each drug uses its nearest-earlier capture.")
    args = parser.parse_args()

    records = []
    captures_used = []
    for drug in DRUGS:
        archive_path = ARCHIVE_DIR / drug["archive_file"]
        if not archive_path.exists():
            print(f"ERROR: {archive_path} not found", file=sys.stderr)
            return 1
        archive = json.loads(archive_path.read_text())
        capture = nearest_capture_on_or_before(archive.get("captures", []), args.date)
        if not capture:
            print(f"WARN: no captures for {drug['archive_file']}", file=sys.stderr)
            continue
        for row in capture.get("suppliers", []):
            records.append(backfill_row_to_openfda_record(row, drug, capture["captureDate"]))
        captures_used.append(f"{drug['archive_file']}:{capture['captureDate']}")
        print(f"  {drug['archive_file']}  capture={capture['captureDate']}  rows={len(capture.get('suppliers', []))}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    now_iso = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    snapshot = {
        # bundledAt stays the capture date so consumers see the real age of the data.
        "bundledAt":      f"{args.date}T00:00:00Z",
        "regeneratedAt":  now_iso,
        "source":         ("Backfill archive capture of openFDA drug shortage pages, nearest-earlier captures to "
                           f"{args.date} (Hurricane Helene pre-landfall snapshot). "
                           "Historical snapshot, not today's live openFDA feed; see data/backfill-archive/NOTICE.txt."),
        "note":           ("Offline fallback used when the live openFDA call cannot be made during the demo. "
                           "Derived from Internet Archive captures of FDA shortage pages via Backfill (Apache 2.0). "
                           "Refresh with scripts/data/fetch_fda_snapshot_from_archive.py."),
        "genericQuery":   [d["generic_name"].split()[0].lower() for d in DRUGS],
        "capturesUsed":   captures_used,
        "total":          len(records),
        "results":        records,
    }
    OUT.write_text(json.dumps(snapshot, indent=2))
    print(f"wrote {OUT.relative_to(OUT.parents[2])}  records={len(records)}  bundledAt={snapshot['bundledAt']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
