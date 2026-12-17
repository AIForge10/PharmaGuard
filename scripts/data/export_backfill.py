#!/usr/bin/env python
"""Export Backfill snapshots for the PharmaGuard demo formulary into data/backfill-archive/.

Run from inside the conda `pharmaguard` env. Dev-only: this script and its outputs are not shipped
inside the Forge app, but `data/backfill-archive/*.json` IS committed so the Time Machine works
without network access.

Source: Backfill repo (Apache 2.0), suppliers.csv + shortage_events.csv.
"""
from __future__ import annotations

import csv
import json
import os
import sys
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from pathlib import Path

BACKFILL = Path(os.environ.get(
    "BACKFILL_DIR",
    Path(__file__).resolve().parents[2].parent / "BackFill",
))
SUPPLIERS = BACKFILL / "data/processed/suppliers.csv"
EVENTS    = BACKFILL / "data/processed/shortage_events.csv"

OUT_DIR = Path(__file__).resolve().parents[2] / "data/backfill-archive"
OUT_DIR.mkdir(parents=True, exist_ok=True)

NOTICE = (
    "Derived from Backfill (https://github.com/AIForge10/Backfill), Apache License 2.0. "
    "Supplier availability rows parsed from public FDA shortage pages captured by the Internet Archive."
)


@dataclass(frozen=True)
class DemoDrug:
    id: str
    name: str
    ai_keys: tuple[str, ...]           # Backfill's normalized key(s)
    product_contains: tuple[str, ...]  # fallback substring match on page_product
    presets: tuple[dict, ...] = ()


# Keep in lock-step with src/p3-data-solver/scout/formulary-match.js
DRUGS: list[DemoDrug] = [
    DemoDrug(
        id="iv-sodium-chloride-0-9-1000ml",
        name="Sodium chloride 0.9% injection, 1000 mL bag",
        ai_keys=("sodium chloride 0.9% injection",),
        product_contains=("sodium chloride 0.9",),
        presets=(
            {"key": "helene-2024",
             "label": "Hurricane Helene lands (Sept 26 2024), last capture before landfall",
             "date": "2024-09-21"},
        ),
    ),
    DemoDrug(
        id="iv-dextrose-monohydrate",
        name="Dextrose monohydrate injection",
        ai_keys=("dextrose monohydrate injection",),
        product_contains=("dextrose monohydrate",),
        presets=(
            {"key": "helene-2024",
             "label": "Hurricane Helene lands (Sept 26 2024)",
             "date": "2024-09-19"},
        ),
    ),
]


def _matches(drug: DemoDrug, ai_key: str, page_product: str) -> bool:
    if ai_key and ai_key in drug.ai_keys:
        return True
    low = (page_product or "").lower()
    return any(p in low for p in drug.product_contains)


def _supplier_rows_by_drug() -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = defaultdict(list)
    with SUPPLIERS.open(newline="") as f:
        r = csv.DictReader(f)
        for row in r:
            ai_key = (row.get("ai_key") or "").strip()
            page_product = row.get("page_product") or ""
            for drug in DRUGS:
                if _matches(drug, ai_key, page_product):
                    out[drug.id].append(row)
                    break
    return out


def _events_by_drug() -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = defaultdict(list)
    with EVENTS.open(newline="") as f:
        r = csv.DictReader(f)
        for row in r:
            product = (row.get("product") or "") + " " + (row.get("ai_key") or "")
            low = product.lower()
            for drug in DRUGS:
                if any(p in low for p in drug.product_contains):
                    out[drug.id].append(row)
                    break
    return out


def _availability(s: str) -> str:
    s = (s or "").lower()
    if s in {"available", "unavailable", "disrupted", "resupply"}:
        return s
    return "unknown"


def _on_allocation(s: str) -> bool:
    return (s or "").strip().lower() in {"true", "1", "yes"}


def build_archive(drug: DemoDrug, supplier_rows: list[dict], events: list[dict]) -> dict:
    # Group by capture_date
    by_day: dict[str, list[dict]] = defaultdict(list)
    for row in supplier_rows:
        cd = (row.get("capture_date") or "").strip()
        if not cd:
            continue
        by_day[cd].append({
            "company":      (row.get("company") or "").strip(),
            "presentation": (row.get("presentation") or "").strip(),
            "availability": _availability(row.get("availability") or row.get("availability_raw", "")),
            "onAllocation": _on_allocation(row.get("on_allocation", "")),
            "reason":       (row.get("shortage_reason") or "").strip(),
            "updatedAt":    (row.get("company_update_date") or "").strip() or cd,
        })

    captures = []
    for cd in sorted(by_day):
        suppliers = by_day[cd]
        n_disrupted = sum(1 for s in suppliers if s["availability"] == "disrupted")
        narrative = None
        if n_disrupted:
            narrative = f"{n_disrupted} of {len(suppliers)} supplier records show supply tightening."
        captures.append({
            "captureDate": cd,
            "status": "currently_in_shortage",
            "suppliers": suppliers,
            "narrative": narrative,
        })

    return {
        "drugId": drug.id,
        "drugName": drug.name,
        "source": "Backfill archive export (data/processed/suppliers.csv)",
        "notice": NOTICE,
        "events": [
            {
                "publicDate":    (e.get("public_date")   or "").strip(),
                "resolvedDate":  (e.get("resolved_date") or "").strip() or None,
                "product":       (e.get("product")       or "").strip(),
                "leftCensored":  (e.get("left_censored") or "").strip().lower() == "true",
            }
            for e in events
        ],
        "captures": captures,
        "presets": list(drug.presets),
    }


def main() -> int:
    if not SUPPLIERS.exists():
        print(f"ERROR: Backfill suppliers.csv not found at {SUPPLIERS}", file=sys.stderr)
        print("Set BACKFILL_DIR env var to point at the Backfill repo root.", file=sys.stderr)
        return 1

    sup = _supplier_rows_by_drug()
    ev  = _events_by_drug()

    for drug in DRUGS:
        archive = build_archive(drug, sup.get(drug.id, []), ev.get(drug.id, []))
        out_path = OUT_DIR / f"{drug.id}.json"
        out_path.write_text(json.dumps(archive, indent=2, sort_keys=False))
        n = len(archive["captures"])
        print(f"  wrote {out_path.relative_to(OUT_DIR.parents[1])}  captures={n}  events={len(archive['events'])}")

    notice_path = OUT_DIR / "NOTICE.txt"
    notice_path.write_text(NOTICE + "\n")
    print(f"  wrote {notice_path.relative_to(OUT_DIR.parents[1])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
