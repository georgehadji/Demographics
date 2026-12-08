"""Acceptance tests generated from INDICATORS, on responses recorded from the live API."""

import dataclasses
import hashlib
from datetime import UTC, datetime
from pathlib import Path

import polars as pl
import pytest

from grpop import harmonize, indicators
from grpop.indicators import Series
from grpop.provenance import Nature, validate_observations
from grpop.snapshots import Snapshot

FIXTURES = Path(__file__).parent / "fixtures"
# Recorded extract per source id. National: Greece and Cyprus, 2023 onwards for
# demo_pjan, demo_pjanind and demo_pjanbroad, 2021 onwards for the others. Regional:
# EL, EL5 and EL51-EL54, 2024 onwards for the population tables, 2023 for the others;
# demo_r_pjangrp3 also EL511, from 2023.
# An indicator or series whose sources have no entry here fails its tests until one is
# recorded.
RECORDED = {
    "eurostat_demo_pjan": "eurostat_demo_pjan_el_cy.json",
    "eurostat_demo_pjanind": "eurostat_demo_pjanind_el_cy.json",
    "eurostat_demo_gind": "eurostat_demo_gind_el_cy.json",
    "eurostat_demo_find": "eurostat_demo_find_el_cy.json",
    "eurostat_demo_frate": "eurostat_demo_frate_el_cy.json",
    "eurostat_demo_fagec": "eurostat_demo_fagec_el_cy.json",  # 2022-2024
    "eurostat_demo_fasec": "eurostat_demo_fasec_el_cy.json",  # all ages, 2021-2024
    "eurostat_demo_fmonth": "eurostat_demo_fmonth_el_cy.json",  # 1960-2025
    "eurostat_demo_r_mwk_ts": "eurostat_demo_r_mwk_ts_el.json",  # total, 2015-W53 onwards
    "eurostat_demo_mexrt": "eurostat_demo_mexrt_el.json",  # 2020-01 onwards
    "eurostat_demo_mager": "eurostat_demo_mager_el.json",  # 2023-2024
    "eurostat_migr_imm8": "eurostat_migr_imm8_el.json",  # 2023-2024
    "eurostat_migr_emi2": "eurostat_migr_emi2_el.json",  # 2023-2024
    "eurostat_hlth_cd_apr": "eurostat_hlth_cd_apr_el_cy.json",  # all causes, 2021-2023
    "eurostat_hlth_hlye": "eurostat_hlth_hlye_el_cy.json",  # 2021-2024
    "eurostat_lfsa_pganws": "eurostat_lfsa_pganws_el_cy.json",  # ACT, EMP; 20-64, 65+
    "eurostat_demo_fordagec": "eurostat_demo_fordagec_el_cy.json",  # 2021-2024
    "eurostat_demo_mlexpec": "eurostat_demo_mlexpec_el_cy.json",
    "eurostat_demo_minfind": "eurostat_demo_minfind_el_cy.json",
    "eurostat_demo_nind": "eurostat_demo_nind_el_cy.json",  # 2021-2024
    "eurostat_demo_ndivind": "eurostat_demo_ndivind_el_cy.json",  # 2021-2024
    "eurostat_yth_demo_030": "eurostat_yth_demo_030_el_cy.json",  # 2021-2025
    "eurostat_migr_pop1ctz": "eurostat_migr_pop1ctz_el_cy.json",  # FOR_STLS, TOTAL; 2023-2025
    "eurostat_migr_pop3ctb": "eurostat_migr_pop3ctb_el_cy.json",  # FOR, TOTAL; 2023-2025
    "eurostat_ilc_lvph01": "eurostat_ilc_lvph01_el_cy.json",  # 2021-2025
    "eurostat_edat_lfse_03": "eurostat_edat_lfse_03_el_cy.json",  # tertiary, 25-64; 2021-2025
    "eurostat_lfst_hhnhtych": "eurostat_lfst_hhnhtych_el_cy.json",  # four types; 2021-2025
    "eurostat_ilc_peps01n": "eurostat_ilc_peps01n_el_cy.json",  # total, broad ages; 2021-2025
    "eurostat_demo_pjanbroad": "eurostat_demo_pjanbroad_el_cy.json",  # 2021 onwards
    "eurostat_proj_25np": "eurostat_proj_25np_el_cy_pl.json",  # EL, CY, PL; 2025-2026
    # Greece's baseline, 2026-2030 (test_cohort: with proj_25np_el_bsl, 2026-2031)
    **{
        f"eurostat_proj_25n{t}": f"eurostat_proj_25n{t}_el.json"
        for t in ("aasfr", "aasmr", "anmig")
    },
    "eurostat_proj_19np": "eurostat_proj_19np_el_cy.json",  # totals, 2019-2026
    "eurostat_proj_23np": "eurostat_proj_23np_el_cy.json",  # totals, 2022-2026
    "eurostat_demo_mlifetable": "eurostat_demo_mlifetable_el_cy.json",  # Mx, qx, ex, lx, Tx
    **{
        f"eurostat_demo_r_{code}": f"eurostat_demo_r_{code}_el5.json"
        for code in (
            "d2jan",
            "pjanind2",
            "pjanaggr3",
            "pjangrp3",
            "gind3",
            "find2",
            "mlifexp",
            "minfind",
        )
    },
}


def data(source_ids, files=None):
    """Snapshots of the recorded responses; ``files`` replaces some, by source id."""
    out = {}
    for source_id in source_ids:
        raw = (FIXTURES / {**RECORDED, **(files or {})}[source_id]).read_bytes()
        snap = Snapshot(
            hashlib.sha256(raw).hexdigest(),
            source_id,
            "https://example.org/x",
            datetime(2026, 9, 29, tzinfo=UTC),
            len(raw),
        )
        out[source_id] = (snap, raw)
    return out


sources = indicators.sources
WITH_OFFICIAL = [name for name, ind in indicators.INDICATORS.items() if ind.official]


@pytest.mark.parametrize("name", list(indicators.INDICATORS))
def test_indicator_output_passes_the_contract(name):
    ind = indicators.INDICATORS[name]
    ours = indicators.compute(ind, data(sources(ind)))
    assert ours.height > 0
    assert set(ours["nature"]) == {"derived"}


@pytest.mark.parametrize("name", WITH_OFFICIAL)
def test_indicator_agrees_with_official_value(name):
    ind = indicators.INDICATORS[name]
    d = data(sources(ind))
    ours = indicators.compute(ind, d)
    compared = ours.join(indicators.read_official(ind, d), on=indicators.KEY)
    assert compared.height > 0, "nothing to compare"
    rows = indicators.disagreements(ind, ours, d)
    assert rows.filter(~pl.col("known") & ~pl.col("corroborated")).is_empty()


@pytest.mark.parametrize("name", list(indicators.SERIES))
def test_series_passes_the_contract(name):
    series = indicators.SERIES[name]
    obs = validate_observations(series.read(data({series.source_id})))
    assert obs.filter(pl.col("geo_code") == "EL")["value"].is_not_null().any()


def test_regional_population_adds_up():
    series = indicators.SERIES["population_regional"]
    obs = series.read(data({series.source_id}))
    assert obs.filter(pl.col("geo_code") == "EL5")["value"].is_not_null().any()
    assert harmonize.hierarchy_gaps(obs).is_empty()


@pytest.mark.parametrize("name", ["sex_ratio", "sex_ratio_regional"])
def test_sex_ratio_is_males_per_100_females(name):
    ind = indicators.INDICATORS[name]
    d = data(sources(ind))
    ours = indicators.compute(ind, d)
    population = ind.inputs["population"].read(d).filter(pl.col("age") == "total")
    for geo, period, value in ours.select("geo_code", "period", "value").iter_rows():
        by_sex = population.filter((pl.col("geo_code") == geo) & (pl.col("period") == period))
        total = {s: v for s, v in by_sex.select("sex", "value").iter_rows()}
        assert value == pytest.approx(100 * total["male"] / total["female"])
    assert set(ours["sex"]) == {"total"} and set(ours["age"]) == {"total"}


def test_life_table_death_rate_and_probability_of_dying_agree():
    """q = m / (1 + m/2) for single years of age, the life table's own relation: it
    fails if the two indicators or the ages are read in the wrong cells."""
    read = {
        n: indicators.SERIES[n].read(data({"eurostat_demo_mlifetable"}))
        for n in ("age_specific_death_rate", "probability_of_dying")
    }
    key = ["geo_code", "period", "sex", "age"]
    both = read["age_specific_death_rate"].join(read["probability_of_dying"], on=key, suffix="_q")
    assert set(both["geo_code"]) == {"EL"}  # Greece only
    age = pl.col("age").cast(pl.Int32, strict=False)  # null for 0-1 classes and 85+, 95+
    single = both.filter(age.is_between(1, 90) & pl.col("value").is_not_null())
    assert single.height > 0
    m, q = single["value"], single["value_q"]
    assert ((q - m / (1 + m / 2)).abs() < 1e-3).all()
    assert set(both.filter(pl.col("age") == "95+")["value_q"].drop_nulls()) == {1.0}


def test_inputs_from_several_sources_are_rejected():
    ind = indicators.INDICATORS["old_age_dependency_ratio"]
    two = dataclasses.replace(ind, inputs={**ind.inputs, "x": indicators.SERIES["net_migration"]})
    with pytest.raises(ValueError, match="one source"):
        indicators.compute(two, data(sources(two)))


def test_disagreement_is_reported():
    ind = indicators.INDICATORS["old_age_dependency_ratio"]
    d = data(sources(ind))
    ours = indicators.compute(ind, d).with_columns(value=pl.col("value") + 0.1)
    assert not indicators.disagreements(ind, ours, d)["known"].any()
    known = dataclasses.replace(ind, known_differences=frozenset({("EL", "2024")}))
    rows = indicators.disagreements(known, ours, d)
    assert rows.filter(pl.col("known"))["geo_code"].unique().to_list() == ["EL"]
    assert set(rows.filter(pl.col("known"))["period"]) == {"2024"}


def test_corroborated_difference_is_explained():
    ind = indicators.INDICATORS["old_age_dependency_ratio"]
    d = data(sources(ind))
    ours = indicators.compute(ind, d).with_columns(value=pl.col("value") + 0.1)
    assert not indicators.disagreements(ind, ours, d)["corroborated"].any()
    (broad,) = ind.corroboration
    bumped = dataclasses.replace(
        broad, formula=lambda i: broad.formula(i).with_columns(value=pl.col("value") + 0.1)
    )
    rows = indicators.disagreements(dataclasses.replace(ind, corroboration=(bumped,)), ours, d)
    assert rows.height > 0
    assert rows["corroborated"].all()


@pytest.mark.parametrize("name", ["old_age_dependency_ratio", "median_age"])
def test_incomplete_ages_are_not_computed(name):
    ind = indicators.INDICATORS[name]
    pop = ind.inputs["population"].read(data(sources(ind)))
    gap = pop.filter(~((pl.col("geo_code") == "EL") & (pl.col("age") == "30")))
    out = ind.formula({"population": gap})
    assert out.filter(pl.col("geo_code") == "EL").is_empty()
    assert not out.filter(pl.col("geo_code") == "CY").is_empty()


def test_preventable_and_treatable_add_up_to_avoidable():
    """A cause on both lists counts half in each, so the two rates add up to the
    avoidable rate within its rounding (two decimals): it fails if a part is read from
    the wrong cells."""
    read = {
        n: indicators.SERIES[f"{n}_mortality_rate"].read(data({"eurostat_hlth_cd_apr"}))
        for n in ("avoidable", "preventable", "treatable")
    }
    key = ["geo_code", "period", "sex"]
    parts = read["preventable"].join(read["treatable"], on=key, suffix="_t")
    both = read["avoidable"].join(parts, on=key, suffix="_p")
    assert both.height == 2 * 3 * 3  # EL and CY, 2021-2023, three sexes
    off = both.select((pl.col("value") - pl.col("value_p") - pl.col("value_t")).abs().max())
    assert off.item() <= 0.011


@pytest.mark.parametrize("age", ["0", "65"])
def test_healthy_life_years_are_part_of_their_own_life_expectancy(age):
    """hlth_hlye gives the life expectancy its healthy years are part of; it is not
    demo_mlexpec's: Greece 2021-2023 up to 0.2 apart, Cyprus up to 0.7 (the comment
    in indicators.SERIES)."""
    d = data({"eurostat_hlth_hlye", "eurostat_demo_mlexpec"})
    healthy = indicators.SERIES[f"healthy_life_years_{age}"].read(d)
    own = Series(
        "eurostat_hlth_hlye",
        "life_expectancy@v1",
        Nature.OFFICIAL_ESTIMATE,
        select={"hlth_hle": f"LE_Y{age}", "unit": "YR"},
        fixed={"age": age},
    ).read(d)
    official = indicators.SERIES[f"life_expectancy_{age}"].read(d)
    key = ["geo_code", "period", "sex"]
    both = own.join(official, on=key, suffix="_o").join(healthy, on=key, suffix="_h")
    assert both.height >= 2 * 3 * 3  # EL and CY, three sexes, three years or more
    assert (both["value_h"] < both["value"]).all()
    off = (both["value"] - both["value_o"]).abs()
    greek = both["geo_code"] == "EL"
    assert off.filter(greek).max() <= 0.2 + 1e-9
    assert off.max() <= 0.7 + 1e-9


def test_latest_keeps_every_row_of_literal_dates():
    # Parsers set retrieved_at with pl.lit; pl.max_horizontal of two such columns gives
    # one row on Windows (Polars 1.44.2), which broke the builds that merge two tables.
    early, late = datetime(2026, 1, 1, tzinfo=UTC), datetime(2026, 2, 1, tzinfo=UTC)
    df = pl.DataFrame({"x": [1, 2, 3]}).with_columns(
        a=pl.lit(early), b=pl.lit(late), v=pl.lit("2024-01"), w=pl.lit("2025-03")
    )
    out = df.select(at=indicators.latest("a", "b"), vintage=indicators.latest("v", "w"))
    assert out["at"].to_list() == [late] * 3
    assert out["vintage"].to_list() == ["2025-03"] * 3
