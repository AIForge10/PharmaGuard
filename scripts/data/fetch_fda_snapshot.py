#!/usr/bin/env python
"""Fetch the current openFDA sodium chloride shortages and bundle them as the offline fallback snapshot.

Dev-only, conda `pharmaguard`. Reads OPENFDA_API_KEY from .env. Writes data/fda-snapshot/current.json.
"""
from __future__ import annotations

import datetime
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass  # .env is optional; OPENFDA_API_KEY may already be in the env

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "data/fda-snapshot/current.json"
OUT.parent.mkdir(parents=True, exist_ok=True)

API_KEY = os.environ.get("OPENFDA_API_KEY")
if not API_KEY:
    print("ERROR: OPENFDA_API_KEY not set (put it in .env or export it).", file=sys.stderr)
    sys.exit(1)

# Match the generic names in src/p3-data-solver/scout/formulary-match.js
GENERICS = ["sodium chloride", "dextrose"]
query = " ".join(f'generic_name:"{g}"' for g in GENERICS)
url = "https://api.fda.gov/drug/shortages.json?" + urlencode({
    "api_key": API_KEY,
    "search": query,
    "limit": 100,
})

print("GET", url.replace(API_KEY, "***"))
with urlopen(url, timeout=15) as resp:
    data = json.load(resp)

snapshot = {
    "bundledAt": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
    "source": "openFDA drug shortages API, fetched during build",
    "note": "Offline fallback used when the live call fails or rate-limits. Refresh via scripts/data/fetch_fda_snapshot.py.",
    "genericQuery": GENERICS,
    "total": data["meta"]["results"]["total"],
    "results": data["results"],
}

OUT.write_text(json.dumps(snapshot, indent=2))
print(f"wrote {OUT.relative_to(OUT.parents[2])}  results={len(data['results'])}  total={data['meta']['results']['total']}")
