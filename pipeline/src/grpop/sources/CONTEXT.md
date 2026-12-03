# pipeline/src/grpop/sources/

Where data comes from (ADR 0005, L1).

| File | What it does |
|---|---|
| `__init__.py` | Package marker |
| `eurostat.py` | `grpop-ingest`: downloads whole Eurostat datasets (or the slice in `ingest_filter`), and the files of registry entries with `ingest` set (GISCO GeoJSON), into the snapshot store, with backoff |
| `probe.py` | `grpop-probe`: checks every registry entry against the live source (and the slice Ingest downloads, for entries with `ingest_filter`) and writes the probe report |
| `registry.py` | Typed, cached access to `registry.yaml` (`load_registry`, `get_source`), licence keys resolved |
| `registry.yaml` | Every source: provider, code, title (and `title_el` for the site), access, licence (by key), phase, verification with evidence |
