# Offline data jobs (data, Python, conda env `pharmaguard`)
Never shipped in the Forge app. Planned scripts:
- `export_backfill.py`: export demo-formulary drugs from Backfill to `data/backfill-archive/*.json`
- `check_drill_data.py`: confirm IV fluid coverage around Oct 2024 (else Sept 2017 Maria), **by Dec 13**
- `build_fda_snapshot.py`: save a cached openFDA snapshot to `data/fda-snapshot/`
Run with `conda activate pharmaguard && python -I scripts/data/<script>.py`.
