"""The data product (ADR 0005, layers L4-L5): ``grpop-build --store DIR --out DIR``.

The build is a function of the latest snapshot of each source, the code and the
reference data. Its DAG is explicit: each entry of ``STEPS`` is one indicator or
official series and the sources it reads. An indicator that differs from its official
counterpart without explanation (``indicators.check``) stops the build. Every output is
validated, written as Parquet and CSV with its rows in key order, and listed in
``manifest.json`` with the sha256 of each file, its sources and the hash of its inputs
(snapshots, code, reference data). An output whose inputs are unchanged and whose files
are intact is not rebuilt. Two builds from the same inputs give the same bytes. Map
geometry (``GEOMETRY``) is written as GeoJSON with its licence inside: it is not under
CC BY (LICENSE-CONTENT.md).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections.abc import Callable
from dataclasses import dataclass, replace
from importlib import metadata
from pathlib import Path
from typing import Any

import polars as pl

from grpop import (
    birth_order,
    cohort,
    decompose,
    economic_dependency,
    groups,
    harmonize,
    indicators,
    life_expectancy,
    migration,
    momentum,
    mortality,
    nowcast,
    projection_accuracy,
    projections,
    prospective,
    reconcile,
    reproduction,
    snapshots,
)
from grpop.definitions import get_definition
from grpop.parse import elstat_pdf, gisco, un_wpp, un_wpp_csv
from grpop.provenance import OBSERVATION_KEY, ObservationSchema, Sex, validate_observations
from grpop.snapshots import Snapshot

COLUMNS = list(ObservationSchema.to_schema().columns)


@dataclass(frozen=True)
class Step:
    sources: frozenset[str]
    run: Callable[[indicators.Data], pl.DataFrame | dict[str, Any]]  # observations or GeoJSON
    # A derived indicator's values are published to the official value's decimals, a
    # series' to the source's where given; the manifest carries them for the site.
    decimals: int | None = None


def _indicator(indicator: indicators.Indicator) -> Step:
    def run(data: indicators.Data) -> pl.DataFrame:
        ours = indicators.compute(indicator, data)
        if indicator.official:
            unexplained, gone = indicators.check(indicator, ours, data)
            if unexplained.height or gone:
                with pl.Config(tbl_rows=-1):
                    raise ValueError(
                        f"{indicator.definition_id}: differences from the official value "
                        f"that are neither listed nor corroborated:\n{unexplained}\n"
                        f"listed differences that are gone or now corroborated: {gone}"
                    )
        return ours

    return Step(frozenset(indicators.sources(indicator)), run, indicator.decimals)


def _series(series: indicators.Series) -> Step:
    return Step(frozenset({series.source_id}), series.read, series.decimals)


if indicators.INDICATORS.keys() & indicators.SERIES.keys():
    raise ValueError("an indicator and a series share a name")


def _with_median(step: Step) -> Step:
    def run(data: indicators.Data) -> pl.DataFrame:
        df = step.run(data)
        assert isinstance(df, pl.DataFrame)
        return groups.with_median(df)

    return replace(step, run=run)


def _adds_up(step: Step) -> Step:
    """Stops the build where ages do not add up to the total or regions to their parent,
    beyond the bounds in ``KNOWN_GAPS``. A listed (period, sex) with no gap left also
    stops it, if it was compared."""

    def run(data: indicators.Data) -> pl.DataFrame:
        df = step.run(data)
        assert isinstance(df, pl.DataFrame)
        known = pl.DataFrame(
            [(p, s, b) for (p, s), b in KNOWN_GAPS.items()],
            schema=["period", "sex", "bound"],
            orient="row",
        )
        ages = harmonize.age_gaps(df).with_columns(off=pl.col("total") - pl.col("sum"))
        regions = harmonize.hierarchy_gaps(df)
        regions = regions.with_columns(off=pl.col("value") - pl.col("children"))
        found = set(pl.concat([g.select("period", "sex") for g in (ages, regions)]).iter_rows())
        gone = (set(KNOWN_GAPS) & set(df.select("period", "sex").iter_rows())) - found
        for name, gaps in (("age_gaps", ages), ("hierarchy_gaps", regions)):
            gaps = gaps.join(known, on=["period", "sex"], how="left").filter(
                pl.col("bound").is_null() | (pl.col("off").abs() > pl.col("bound"))
            )
            if gaps.height or gone:
                with pl.Config(tbl_rows=20):
                    raise ValueError(f"{name}:\n{gaps}\nlisted gaps that are gone: {sorted(gone)}")
        return df

    return replace(step, run=run)


ADDS_UP = {"population_by_age_group_regional"}
# demo_r_pjangrp3 (updated 2026-08-28), 2018, total and female: in 19 cells the age
# groups or the regions add up to 3 persons more or less than the published value
# (e.g. EL645 total 37,978, its age groups 37,975; EL 85-89 242,204, its regions
# 242,207). VERIFIED 2026-10-03 that the regional totals equal demo_r_pjanaggr3 and male
# + female. Cause UNKNOWN. (period, sex) -> the largest difference allowed, in persons.
KNOWN_GAPS = {("2018", "total"): 3, ("2018", "female"): 3}
# National rates and means get the EU-27 median as a comparator; counts do not, nor do
# series of Greece alone (geo_prefix), which have no member states to take it from.
_national = {
    **{n: i.definition_id for n, i in indicators.INDICATORS.items()},
    **{n: s.definition_id for n, s in indicators.SERIES.items() if not s.geo_prefix},
}
MEDIAN = {
    n
    for n, d in _national.items()
    if not n.endswith("_regional") and get_definition(d).unit != "persons"
}
_POPULATION, _FERTILITY = (
    indicators.SERIES["population"],
    indicators.INDICATORS["total_fertility_rate"].official[0],
)
PEER_GROUPS = Step(
    frozenset({_POPULATION.source_id, _FERTILITY.source_id}),
    lambda data: groups.check(_POPULATION.read(data), _FERTILITY.read(data)),
)
GEOMETRY = {
    "geometry_el_nuts2": Step(
        frozenset({"gisco_nuts2_2024_geo"}),
        lambda data: gisco.greek_regions(*data["gisco_nuts2_2024_geo"], level=2),
    ),
}


def _gated(data: indicators.Data) -> pl.DataFrame:
    """EUROPOP2025, once our cohort-component step reproduces its baseline for Greece
    (the engine's gate, PROPOSAL §5.2)."""
    cohort.reproduce(data)
    return projections.read(data)


def _momentum(data: indicators.Data) -> pl.DataFrame:
    """The Momentum variant's population, once our step reproduces it for women."""
    momentum.reproduce(data)
    return un_wpp_csv.momentum(*data[momentum.POPULATION])


def _mortality(data: indicators.Data) -> pl.DataFrame:
    """The medium variant's life expectancy at 0 and 65 by sex, once our Lee-Carter
    reproduces its death rates for Greece and Kannisto its oldest ages."""
    mortality.reproduce(data)
    mortality.reproduce_kannisto(data)
    return pl.concat(
        un_wpp_csv.life_expectancy(*data[source_id], Sex(sex))
        for sex, source_id in mortality.TARGET.items()
    )


# EUROPOP2025 (ADR 0008): Greece in full detail; totals of every area, whose baseline
# is checked against the observed population in its base year.
PROJECTIONS = {
    "population_projection": Step(
        frozenset({projections.SOURCE}) | cohort.SOURCES,
        lambda data: _gated(data).filter(pl.col("geo_code") == "EL"),
    ),
    # UN WPP 2024, Greece and every peer group member, checked against demo_pjan.
    "population_projection_wpp": Step(
        frozenset({un_wpp.SOURCE_ID, _POPULATION.source_id}),
        lambda data: projections.wpp_checked(
            un_wpp.to_observations(*data[un_wpp.SOURCE_ID], set(groups.GROUPS["geo_code"])),
            _POPULATION.read(data),
        ),
    ),
    # WPP 2024's Momentum variant for Greece, once our step reproduces it (Δ9).
    "population_projection_wpp_momentum": Step(momentum.SOURCES, _momentum),
    # WPP 2024's projected life expectancy, once our Lee-Carter reproduces it (Δ9).
    "life_expectancy_projection_wpp": Step(mortality.SOURCES, _mortality),
    # Ours: Lee-Carter with drift from Eurostat's life tables, a scenario (Δ9).
    "life_expectancy_scenario_lc": Step(mortality.OURS_SOURCES, mortality.ours),
    "population_projection_totals": Step(
        frozenset({projections.SOURCE, _POPULATION.source_id}),
        lambda data: projections.totals(projections.read(data), _POPULATION.read(data)),
    ),
}


def _elstat(definition_id: str, decimals: int | None = None) -> Step:
    def run(data: indicators.Data) -> pl.DataFrame:
        df = elstat_pdf.to_observations(*data[elstat_pdf.SOURCE_ID])
        df = df.filter(pl.col("definition_id") == definition_id)
        if definition_id in reconcile.CHECKS:
            reconcile.check(definition_id, df, data)  # Δ8c: against Eurostat
        return df

    sources = {elstat_pdf.SOURCE_ID, *reconcile.sources(definition_id)}
    return Step(frozenset(sources), run, decimals)


# ELSTAT natural movement (Δ8a-b, d): one file per definition; births and deaths of Greece
# and its regions, with Greece's by sex and age, the rest of Greece only. ELSTAT's rates
# have one decimal. Not in ADDS_UP: Greece's counts include residents abroad, whom no
# region holds; the parser checks every sum itself.
ELSTAT = {
    "live_births_elstat": _elstat(elstat_pdf.BIRTHS),
    "deaths_elstat": _elstat(elstat_pdf.DEATHS),
    "natural_change_elstat": _elstat(elstat_pdf.NATURAL_CHANGE),
    "live_births_foreign_citizen_mother_elstat": _elstat(elstat_pdf.FOREIGN_MOTHER),
    "live_births_outside_marriage_elstat": _elstat(elstat_pdf.OUTSIDE_MARRIAGE),
    "stillbirths_elstat": _elstat(elstat_pdf.STILLBIRTHS),
    "infant_mortality_rate_elstat": _elstat(elstat_pdf.INFANT_RATE, 1),
    "perinatal_mortality_rate_elstat": _elstat(elstat_pdf.PERINATAL_RATE, 1),
    "neonatal_mortality_rate_elstat": _elstat(elstat_pdf.NEONATAL_RATE, 1),
    "live_births_normal_delivery_elstat": _elstat(elstat_pdf.NORMAL_DELIVERY),
    "live_births_caesarean_elstat": _elstat(elstat_pdf.CAESAREAN),
    "marriages_elstat": _elstat(elstat_pdf.MARRIAGES),
    "civil_marriages_elstat": _elstat(elstat_pdf.CIVIL_MARRIAGES),
    "civil_partnerships_elstat": _elstat(elstat_pdf.PARTNERSHIPS),
    "first_marriages_elstat": _elstat(elstat_pdf.FIRST_MARRIAGES),
    "divorces_elstat": _elstat(elstat_pdf.DIVORCES),
    "divorces_per_100_marriages_elstat": _elstat(elstat_pdf.DIVORCE_RATIO, 1),
    "divorced_persons_elstat": _elstat(elstat_pdf.DIVORCED),
    # Δ9j: the shares ELSTAT prints, checked against its counts
    "live_births_outside_marriage_share_elstat": _elstat(elstat_pdf.OUTSIDE_SHARE, 1),
    "caesarean_share_elstat": _elstat(elstat_pdf.CAESAREAN_SHARE, 1),
    # Δ9k: deaths per 100 live births, as ELSTAT's "Αναλογία" (printed to the unit)
    "deaths_per_100_live_births_elstat": _elstat(elstat_pdf.DEATHS_PER_BIRTHS, 0),
}
# Δ9: derived values from several Eurostat tables (ADR 0009)
DECOMPOSITION = {
    "births_change": Step(decompose.SOURCES, decompose.births_change, 0),
    # Δ9b
    "total_fertility_rate_by_order": Step(
        birth_order.SOURCES, birth_order.total_fertility_rate_by_order, 2
    ),
    # Δ9d
    "prospective_old_age_dependency": Step(
        prospective.SOURCES, prospective.prospective_old_age_dependency, 1
    ),
    # Δ9e
    "projection_accuracy": Step(
        projection_accuracy.SOURCES, projection_accuracy.projection_accuracy, 2
    ),
    # Δ9f
    "reproduction_rates": Step(reproduction.SOURCES, reproduction.reproduction_rates, 3),
    # Δ9g: one Eurostat table, a model with its backtest
    "births_nowcast": Step(nowcast.SOURCES, nowcast.births_nowcast, 0),
    # Δ9i
    "life_expectancy_change": Step(
        life_expectancy.SOURCES, life_expectancy.life_expectancy_change, 3
    ),
    # Δ9l
    "net_migration_by_age": Step(migration.SOURCES, migration.net_migration_by_age, 0),
    # Δ9o
    "economic_old_age_dependency": Step(
        economic_dependency.SOURCES, economic_dependency.economic_old_age_dependency, 1
    ),
    # Δ9: momentum and intrinsic growth rate; the engine's WPP gate is its own step above
    "population_momentum": Step(momentum.EUROSTAT_SOURCES, momentum.momentum, 3),
}
_STEPS = {
    **{name: _indicator(i) for name, i in indicators.INDICATORS.items()},
    **{name: _series(s) for name, s in indicators.SERIES.items()},
    **GEOMETRY,
    "peer_groups": PEER_GROUPS,
    **PROJECTIONS,
    **ELSTAT,
    **DECOMPOSITION,
}
STEPS = {
    name: _with_median(step) if name in MEDIAN else _adds_up(step) if name in ADDS_UP else step
    for name, step in _STEPS.items()
}


def latest(store: Path, pin: set[str] | None = None) -> dict[str, Snapshot]:
    """The latest snapshot of every source the build reads; with ``pin`` (sha256s, e.g.
    a release's snapshots.txt), the latest among those only."""
    out = {}
    for source_id in sorted(set().union(*(step.sources for step in STEPS.values()))):
        history = [s for s in snapshots.history(store, source_id) if not pin or s.sha256 in pin]
        if not history:
            raise ValueError(f"no snapshot of {source_id} in {store}")
        out[source_id] = history[-1]
    return out


def _code_hash() -> str:
    """Code, reference data and the version of each dependency that computes, parses or
    writes values (pyproject's, read from the installed metadata). Dependencies with a
    platform marker (tzdata on Windows) are left out, so the hash is the same on every
    platform."""
    h = hashlib.sha256()
    for req in sorted(r for r in metadata.requires("grpop") or [] if ";" not in r):
        name = re.match(r"[A-Za-z0-9_.-]+", req)
        assert name
        h.update(f"{name[0]}=={metadata.version(name[0])}\n".encode())
    package = Path(__file__).parent
    files = [*package.rglob("*.py"), *package.rglob("*.yaml"), *harmonize.REFERENCE.rglob("*")]
    for path in sorted((p for p in files if p.is_file()), key=Path.as_posix):
        h.update(path.read_bytes().replace(b"\r\n", b"\n"))  # same hash on Windows checkouts
    return h.hexdigest()


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _write(df: pl.DataFrame | dict[str, Any], out: Path, name: str) -> dict[str, str]:
    if isinstance(df, dict):
        file = f"{name}.geojson" if df.get("type") == "FeatureCollection" else f"{name}.json"
        text = json.dumps(df, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        (out / file).write_bytes(text.encode())
        return {file: _sha256(out / file)}
    df = validate_observations(df.select(COLUMNS).sort(OBSERVATION_KEY, nulls_last=True))
    df.write_parquet(out / f"{name}.parquet")
    df.write_csv(out / f"{name}.csv")
    return {f: _sha256(out / f) for f in (f"{name}.parquet", f"{name}.csv")}


def build(store: Path, out: Path, pin: set[str] | None = None) -> list[str]:
    """Build every step into ``out``; returns the names of the steps that were rebuilt."""
    snaps, code = latest(store, pin), _code_hash()
    manifest_path = out / "manifest.json"
    old = json.loads(manifest_path.read_bytes()) if manifest_path.exists() else {}
    out.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, Any] = {}
    rebuilt = []
    try:
        for name, step in STEPS.items():
            used = [snaps[s] for s in sorted(step.sources)]
            # retrieved_at and source_url are in the output rows, so they are inputs too.
            sources = [
                {
                    "source_id": s.source_id,
                    "sha256": s.sha256,
                    "source_url": s.source_url,
                    "retrieved_at": s.retrieved_at.isoformat(),
                }
                for s in used
            ]
            inputs = hashlib.sha256(json.dumps([code, sources]).encode()).hexdigest()
            entry = old.get(name)
            if not (
                entry
                and entry["inputs"] == inputs
                and all(
                    (out / f).exists() and _sha256(out / f) == h for f, h in entry["files"].items()
                )
            ):
                df = step.run({s.source_id: (s, snapshots.read(store, s.sha256)) for s in used})
                files = _write(df, out, name)
                rows = (
                    len(df["features"] if "features" in df else df["groups"])
                    if isinstance(df, dict)
                    else df.height
                )
                entry = {"inputs": inputs, "rows": rows, "sources": sources, "files": files}
                if step.decimals is not None:
                    entry["decimals"] = step.decimals
                rebuilt.append(name)
                print(f"{name}: {rows} rows", flush=True)
            manifest[name] = entry
    finally:
        # Also after a failed step, so the manifest matches the files already rewritten.
        # Steps not reached keep their old entries. Files of removed steps stay, unlisted.
        current = {n: manifest.get(n) or old.get(n) for n in STEPS}
        text = json.dumps({n: e for n, e in current.items() if e}, indent=1, sort_keys=True)
        manifest_path.write_bytes((text + "\n").encode())
    return rebuilt


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[1] if __doc__ else None)
    parser.add_argument("--store", type=Path, required=True)
    parser.add_argument("--out", type=Path)
    parser.add_argument(
        "--list-snapshots",
        action="store_true",
        help="print the sha256 of every snapshot the build reads, and exit",
    )
    parser.add_argument(
        "--pin", type=Path, help="build from the snapshots listed in this file (sha256 per line)"
    )
    args = parser.parse_args(argv)
    if args.out is None and not args.list_snapshots:
        parser.error("--out is required")
    pin = set(args.pin.read_text().split()) if args.pin else None
    try:
        if args.list_snapshots:
            print("\n".join(sorted({s.sha256 for s in latest(args.store, pin).values()})))
        else:
            build(args.store, args.out, pin)
    except ValueError as e:
        print(e, file=sys.stderr)
        return 1
    return 0
