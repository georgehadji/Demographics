# Audit fix plan (2026-10-21)

- **Source:** the whole-repo audit of 2026-10-21 (findings 1–8), on `main` at `3310f46`.
- **Status:** S1–S7 merged on 2026-10-21 (#91–#97), each after green CI; CI and Build green on `main` at `c5580d3`. Manual checks of S2 and S3 run on 2026-10-22 (results under each step). Open: action O1, and with it the S3 checks that need the `zenodo` environment.
- **Rule:** as in `IMPLEMENTATION-PLAN.md`, each step is one pull request with green CI. A step is done when its check passes, not when the code is written.
- **Scope:** only the eight findings. No new features, layers or dependencies.

Every step keeps the architecture of [ADR 0005](decisions/0005-software-architecture.md) and the single-source rule of [ADR 0006](decisions/0006-single-source-of-truth.md). Each step also updates the `CONTEXT.md` of every folder where a file is added (`pipeline/tests/test_context.py`), and the `CLAUDE.md` line about any behaviour it changes.

## Paradigms per module

Each fix uses the style the module already has. It brings in none of its own.

| Module | What it already is | Pattern the fixes use |
|---|---|---|
| `pipeline/src/grpop` (L2–L5) | Functional data flow: pure functions from Polars frames to Polars frames, declared in data tables (`INDICATORS`, `SERIES`, `STEPS`) | One shared pure expression helper instead of eight copies (F1). A content-addressed cache key derived from metadata, not a hand list (F6). Fail fast with context (F7) |
| `pipeline/src/grpop/sources` (L1, I/O edge) | An imperative shell around pure checks (`_check`) | Keep partial failures apart: every entry is tried, every error is gathered and raised together as a stdlib `ExceptionGroup` (F2) |
| `site/src` (L6, read-only gateway) | Synchronous functions over files listed in the manifest | Memoization of immutable reads (F4, F5). Load modules lazily per command (F4). Batch only if measurement shows it is needed (F4c) |
| `.github/workflows` | Declarative jobs with least privilege | Server-side guards (environment protection), immutable references (commit SHAs), a platform matrix (F1, F3, F8) |

## Order and dependencies

| # | Step | Finding | Depends on | Can run in parallel with |
|---|---|---|---|---|
| S1 | One helper for the latest date of several inputs, plus a Windows CI job | F1 | — | S2, S3, S4, S7 |
| S2 | Ingest tries every source and fails at the end | F2 | — | S1, S3, S4, S7 |
| S3 | Zenodo only from `main`, behind an approval | F3 | owner action O1 | all |
| S4 | Manifest errors name the line | F7 | — | all |
| S5 | Build cache key includes the versions of value-making dependencies | F6 | S1 (so the full rebuild it causes happens once, after S1 has changed the code anyway) | S6, S7 |
| S6 | Site: cache reads, load modules lazily, then measure | F4, F5 | — | S5, S7 |
| S7 | Pin the actions of write-permission workflows to commit SHAs | F8 | owner decision O2 | all |

S1 comes first: it is the only finding where tests fail today.

---

## S1. One helper for "latest date of several inputs" (F1)

**Diagnosis (VERIFIED 2026-10-21 on this Windows checkout, Polars 1.44.2, runtime `rt32`, Python 3.12 and 3.14 alike):**

- `pl.max_horizontal(a, b)` returns **one row** when `a` and `b` are both temporal columns made from a literal. The parsers set `retrieved_at` with `pl.lit(snapshot.retrieved_at)`, so it is such a column. Integer literals behave the same.
- The same call on string literals (`vintage`) returns the full height. `pl.when(a >= b).then(a).otherwise(b)` and `pl.concat_list(a, b).list.max()` both return the full height.
- On Linux CI the same commit and lock pass (CI and Build green on `3310f46`). The cause is platform-specific. HYPOTHESIS: it is a Polars bug in the Windows build of the runtime wheel.
- **Failing today:** `test_decompose`, `test_economic_dependency`, `test_momentum` (2), `test_reproduction` (1 failure, 1 error), `test_projection_accuracy` (1 error).

**The same rule lives in eight places.** "The provenance date of a derived value is the latest one of its inputs" is written out in each of these:

- `birth_order.py:75`
- `decompose.py:87,111`
- `life_expectancy.py:155-156`
- `migration.py:128`
- `projection_accuracy.py:72-73`
- `prospective.py:84,126`
- `reproduction.py:81`

The `_DATES = ["vintage", "retrieved_at"]` constant is duplicated per module too. ADR 0009 (multi-source provenance) is the decision these sites implement.

**Change:**

1. In `indicators.py`, next to `carried()` (the existing home of "how provenance is aggregated"), add one pure function. Each module's `_DATES` is then imported from there as `DATES`:
   ```python
   DATES = ["vintage", "retrieved_at"]

   def latest(*columns: str | pl.Expr) -> pl.Expr:
       """The latest of several inputs' dates, row by row (ADR 0009). Not max_horizontal:
       on Windows it returns one row for literal datetime columns (Polars 1.44.2)."""
       return pl.concat_list(*columns).list.max()
   ```
   This is `concat_list(...).list.max()`, not `when/otherwise`: it takes any number of columns, which `decompose.py:111` and `migration.py:128` need. The `shortcut:` rule does not apply. This is a workaround with a named reason, kept in the docstring.
2. Replace the eight call sites with `latest(...)`. Leave `min_horizontal` / `max_horizontal` on numbers alone (`migration.py:87`, `prospective.py:94`). They work on non-literal columns, and changing them is out of scope.
3. **Regression test** in `tests/test_indicators.py`: build a frame whose `retrieved_at` columns are `pl.lit` datetimes with UTC, apply `latest`, and assert the height and the later value. It fails on Windows with `max_horizontal` and passes with `latest`.
4. **Guard:** add `windows-latest` to the `pipeline` job of `ci.yml` as a matrix (`os: [ubuntu-latest, windows-latest]`). Only that job, and only `pytest`; ruff and mypy stay Linux-only. The Build workflow stays Linux, because its byte-for-byte comparison is a Linux promise.
5. Optional, owner action O3: report the bug to Polars with the minimal example. That is outward-facing, so the editor decides.

**Check:**

- `uv run pytest -q` is green on this Windows checkout: 323 passed, 0 failed.
- The new Windows CI job is green.
- `grep -rn "max_horizontal(.*_DATES\|max_horizontal(\"vintage\|max_horizontal(\"retrieved" src` finds nothing.
- The Build workflow's two builds are still identical, and their data files are unchanged from the last Build artifact (only `manifest.json` `inputs` change, because the code changed).

---

## S2. Ingest tries every source and fails at the end (F2)

**Today:** `sources/eurostat.py:ingest` stops at the first failed `fetch` or `_check`. In `ingest.yml` the step then fails before `new-lines.jsonl` is written, so the upload step does not run. Every source already stored that run is lost to the release.

**Change:**

1. `ingest(...)` tries each entry inside `try/except (httpx.HTTPError, ValueError)`. JSON errors are a `ValueError`. `KeyboardInterrupt` and programming errors still propagate. It stores what succeeds, and at the end raises
   `ExceptionGroup(f"{len(errors)} of {len(entries)} sources failed", errors)`, with each error carrying its `entry.id` (via `add_note`).
   This uses only the stdlib (Python ≥ 3.11), keeps the function's contract ("raises on a bad response"), and loses nothing.
2. `main` catches the `ExceptionGroup` with `except* (httpx.HTTPError, ValueError)`. It prints one line per failed source to stderr and returns 1, after printing the stored snapshots as today.
3. `ingest.yml`:
   - The "Download sources" step writes `before` to `$GITHUB_ENV` before running `grpop-ingest`.
   - The `tail -n +$((before + 1))` line moves into the upload step.
   - The upload step gets `if: ${{ !cancelled() }}`. New objects and their manifest lines are uploaded even when some sources failed, and the job still ends red.
   - Order stays as it is: objects first, then their manifest part. `snapshots.put` already writes the object before its line.
4. Update the module docstring ("Fails on the first bad response"), the workflow header comment and the `CLAUDE.md` line on `grpop-ingest`.

**Tests** (`tests/test_eurostat.py`, existing `httpx.MockTransport` style):

- Three entries, where the middle one returns 500 on every try. The first and third are stored, and `pytest.raises(ExceptionGroup)` holds one `HTTPStatusError` noted with the middle id.
- Update `test_ingest_refuses_*`: same assertion, now on the group's only exception.

**Check:**

- Tests green.
- A manual `workflow_dispatch` run of Ingest with one registry entry temporarily pointed at a 404 URL, on a branch, never merged: the other objects and a manifest part are uploaded, and the job is red.

**Result (2026-10-22):** Ingest run 39729719584 on the throwaway branch `s2-ingest-check` (deleted after the run), with `gisco_nuts2_2024_geo` pointed at a 404. The job is red; only that source failed (`404 Not Found`); the other 50 were downloaded. None had changed since the last run, so `snapshots.put` stored nothing, and the upload step ran after the failure and reported "No new snapshots." The upload of new objects after a failure was therefore not exercised by this run. The `snapshots` release is unchanged.

---

## S3. A Zenodo DOI only from `main`, behind the editor's approval (F3)

**Today:** `publish.yml` can deposit on the real Zenodo from any branch.

**Change (two layers, both declarative):**

1. Workflow guard: on the `publish` job,
   ```yaml
   if: inputs.target == 'sandbox' || github.ref == 'refs/heads/main'
   environment: ${{ inputs.target == 'zenodo' && 'zenodo' || 'zenodo-sandbox' }}
   ```
2. **Owner action O1** (repository settings, not code):
   - Create the environment `zenodo` with "Deployment branches: `main` only" and the editor as required reviewer. This matches "the editor approves every publication".
   - Move `ZENODO_TOKEN` into it.
   - Put `ZENODO_SANDBOX_TOKEN` in `zenodo-sandbox` without a reviewer.

   This server-side rule holds even if the YAML guard is edited away on a branch.
3. Update the workflow header comment and the `CLAUDE.md` publish line.

**Check:**

- On a branch: `target: zenodo` is skipped, and `target: sandbox` runs.
- On `main`: `target: zenodo` waits for approval.
- Never test this step against the real Zenodo.

**Result (2026-10-22):** Publish run 39733904015 from `main`, version 1.0.0, `target: sandbox`: both builds identical, deposited on sandbox.zenodo.org (test DOI 10.5072/zenodo.624596), the GitHub Release step skipped. The run created the `zenodo-sandbox` environment, without rules. Not yet checked: `target: zenodo` skipped on a branch, and waiting for approval on `main`; the second needs O1.

---

## S4. Manifest errors name the line (F7)

**Today:** one torn line in `manifest.jsonl` raises a bare `JSONDecodeError` from `snapshots.history`.

**Change:** keep the error strict, add context. In `history`, enumerate the lines and wrap `json.loads` and `Snapshot(**rec)`:
```python
raise ValueError(f"{manifest}:{n}: not a snapshot record ({e})") from e
```
`build.main` already prints `ValueError`s. Lines are not skipped: a record that cannot be read is a store fault, and skipping it would silently build from an older snapshot.

**Test** (`tests/test_snapshots.py`): a manifest whose second line is cut in half. Assert `ValueError` with `":2:"` in the message.

**Check:** test green; there is no other change in behaviour.

---

## S5. The build cache key includes the dependencies that make values (F6)

**Today:** `build._code_hash` covers the code, the reference data and `polars.__version__`. A numpy, pdfplumber or fastexcel upgrade (which change computed or parsed values) does not invalidate a reused `--out`.

**Change:** derive the list, do not type it (ADR 0006). In `_code_hash`, hash the name and version of every runtime requirement of `grpop` that has no environment marker:
```python
for req in sorted(r for r in metadata.requires("grpop") or [] if ";" not in r):
    name = re.match(r"[A-Za-z0-9_.-]+", req)[0]
    h.update(f"{name}=={metadata.version(name)}".encode())
```
`metadata` is `importlib.metadata`. Requirements with a marker (`tzdata ; sys_platform == 'win32'`) are left out, so the hash, and with it `manifest.json`, stays the same on Windows and Linux. This keeps the intent of the CRLF normalisation already there. `polars.__version__` is then covered by the loop. Remove the separate line.

**Test** (`tests/test_build.py`): monkeypatch `metadata.version` to return a different numpy version, and assert `_code_hash()` changes.

**Check:**

- Tests green.
- Build workflow: two builds identical, and only the `inputs` field of `manifest.json` differs from the previous Build artifact. All data files are byte-identical.
- One full rebuild is expected and stated in the PR.

---

## S6. Site: cache reads, load modules lazily, then measure (F4, F5)

**Today:**

- Each `{{< fact >}}` and `{{< chart >}}` runs a fresh `node src/cli.js`.
- `product.js` statically imports jsdom and all chart types even for a `fact`.
- Within one process, `load()` re-reads, re-hashes and re-parses the same CSV. `pages.js` `region()` calls it once per region per indicator.

**S6a. Memoize the reads (F5, and F4 within a process).** In `product.js`:

- Cache `manifest(dir)` and `load(dir, name)` in module-level `Map`s keyed by `dir` and `dir + "\0" + name`.
- Freeze each cached row and array with `Object.freeze`. ES modules are strict, so any later mutation throws instead of corrupting the cache. A grep of `charts/src` and `site/src` finds no row mutation today. The freeze makes that a rule.
- The check order is unchanged: the manifest is listed first, then the sha256, then provenance per row. A failed read is not cached.

**S6b. Load modules lazily per command (F4).**

- Move `chart()`, `panel()`, `LABELS` and the chart-type imports from `product.js` into a new `site/src/figure.js`. `product.js` stays the gateway: it keeps `load`, `fact`, `geometry` and `decimals`, and imports neither jsdom nor Plot.
- `cli.js` loads only what its command needs, with `await import(...)`: `fact` gets `product.js`, `chart` gets `figure.js`.
- `pages.js` keeps importing from `product.js`.
- Update `site/src/CONTEXT.md` and `site/test` imports.

**S6c. Measure, then decide.**

- Record in the PR: the shortcode count of one full render (`grep -c "{{< fact\|{{< chart"` over the generated pages), the time of one `node src/cli.js fact …`, and the wall time of `quarto render` in the Build job, before and after S6a–b.
- Batching is a separate later step, only if the render still takes more than about 10 minutes or grows linearly with no end in sight. In that step the shortcode returns a placeholder, and a document-level Lua filter collects all facts and resolves them in one `node src/cli.js facts` call with JSON in and out.
- Do not precompute facts into the generated pages: ADR 0005 L6 says pages hold shortcodes only.

**Tests** (`site/test/product.test.js`):

- Two `load` calls return the same frozen array.
- A row cannot be changed.
- A file whose sha256 no longer matches still throws on the first call.

**Check:**

- `npm test` green in `site/`.
- The Build render passes, including the two deliberately wrong pages.
- `_site` output is byte-identical to before (a diff of the Build artifacts).
- Times recorded in the PR.

---

## S7. Pin actions to commit SHAs where they hold write rights (F8)

**Today:** every workflow uses tags (`actions/checkout@v4`, `astral-sh/setup-uv@v6`, …). `ingest.yml` and `publish.yml` have `contents: write`, publish holds the Zenodo token, and the `deploy` job of `build.yml` has `pages: write` and `id-token: write`.

**Change:**

1. In `ingest.yml`, `publish.yml` and `build.yml`, replace each `uses: owner/action@vN` with `uses: owner/action@<full commit SHA> # vN`. Look up each SHA from the action's release page at the time of the change. Never write a SHA from memory.
2. **Owner decision O2:** add `.github/dependabot.yml` for the `github-actions` ecosystem, weekly, so the pins do not go stale. It opens pull requests on its own, so the editor decides. If added, list it in `CONTEXT.md` with the `.github` folder.
3. `ci.yml`, `visual.yml`, `source-probe.yml` and `bibliography.yml` have only `contents: read` and no secrets, so they may stay on tags. Pinning them too is consistent but optional.

**Check:** every workflow touched still runs: CI on push, Build on push, Ingest by `workflow_dispatch`, and Publish with `target: sandbox` only.

---

## Actions for the responsible editor

| # | Action | Needed by |
|---|---|---|
| O1 | Create the environments `zenodo` (branch `main`, required reviewer) and `zenodo-sandbox`, and move the two Zenodo tokens into them | S3 |
| O2 | Decide whether Dependabot may open pull requests for action pins. **Decided 2026-10-21: no**; pins are updated by hand | S7 |
| O3 | Decide whether to report the Polars `max_horizontal` bug upstream (outward-facing) | S1, optional |
| O4 | Approve this plan before S1 starts. **Done 2026-10-21** | all |
| O5 | Keep Zenodo's GitHub integration off for this repository: with it on, every GitHub release (e.g. `data-v1.0.0`, made by Publish) is archived as a second DOI of the source code. Found 2026-10-21; the duplicate 10.5281/zenodo.23139198 was deleted by the owner the same day (tombstone), 10.5281/zenodo.23139191 kept. **Done** | S3 |

## Not covered by this plan

The audit did not read these, so this plan proposes nothing for them:

- `parse/elstat_pdf.py`
- the second half of `indicators.py`
- `mortality.py`, `momentum.py`
- `charts/src/*`, `charts/visual/`

The Node tests, a real build and a site render were not run during the audit. S1, S5 and S6 run them as their checks.
