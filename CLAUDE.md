# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**This file routes; it holds no module facts.** Start every task with [`CONTEXT.md`](CONTEXT.md) (what the project does, every folder, where to start a task), then read the `CONTEXT.md` of the package you work in: its contract (reads, writes, human check), one row per file, and its rules for working there. Find files there before searching. When you add, remove, rename or repurpose a file, update its folder's `CONTEXT.md` in the same change (`pipeline/tests/test_context.py` enforces it). Other agents enter through `AGENTS.md`, which points here.

**Κοόρτες / Kohortes** (open demographic analysis of Greece; see ADR 0003): a non-commercial research and publication project on the demography of Greece. Goal: public credibility.
Claude builds everything (code, analysis, text, design). The responsible editor is **Georgios-Chrysovalantis Chatzivantsidis**, who approves every publication.
There is **no external reviewer yet**. Publications must never be presented as reviewed. By the editor's decision (2026-12-03) the website shows no review-tier line and no AI-use page, and its text does not mention AI; `AI_USE.md` stays in the repository.
Licences: code MIT, content and derived data CC BY 4.0, subject to the source terms.
The authoritative plan is `docs/PROPOSAL.md` (Greek). Decisions live in `docs/decisions/`. Read both before starting a new phase. The current phase and its progress: `docs/IMPLEMENTATION-PLAN.md`.

## Non-negotiable rules

- **Single source of truth ([ADR 0006](docs/decisions/0006-single-source-of-truth.md)).** Every fact has exactly one home (the table in ADR 0006). Code reads it and text links to it; never copy values (codes, URLs, numbers, licence terms, units, colours) into a second place. Derived files are generated, never hand-edited. When you find a duplicate, remove it or add it to step A5 of `docs/IMPLEMENTATION-PLAN.md`.
- **No number without provenance.** Every value passes the contract in `pipeline/src/grpop/provenance.py`, which defines the fields, the `nature`/`status` vocabulary and the observation key. `retrieved_at` is set by the pipeline, never by hand. Official ≠ verified: ELSTAT net migration is an `official_estimate`.
- **Never type a number into prose.** Publications are Quarto documents with inline computed values.
- **Never write a citation from memory.** Every cited work is a row of `data/bibliography/references.csv`; `grpop-bib` (the `Bibliography` workflow) resolves each DOI and fails unless title and authors match.
- Never overwrite a source value silently. Snapshots are immutable, and revisions are stored as history.
- Every `derived` indicator that an official source also publishes must match it within rounding, enforced by a test.
- Every model must reproduce a published result before it produces a new one (e.g. the cohort-component engine must reproduce the EUROPOP2025 baseline).
- Scenarios are labelled as mathematical consequences of assumptions, never as forecasts or policy effects.
- Migration terminology: distinguish foreign citizens, foreign-born, and migration flows vs stocks. Never use ethnic framing.
- In user-facing text, mark claims as VERIFIED / INFERENCE / HYPOTHESIS / UNKNOWN where certainty matters.

## Where the rest lives

| You are working on | Read first |
|---|---|
| The data pipeline (`grpop`), its sources, definitions, indicators, build, releases | [`pipeline/CONTEXT.md`](pipeline/CONTEXT.md), then `pipeline/src/grpop/CONTEXT.md` |
| Design tokens, the number format, the design system rules (PROPOSAL §7A) | [`design/CONTEXT.md`](design/CONTEXT.md) |
| Charts and the epistemic grammar | [`charts/CONTEXT.md`](charts/CONTEXT.md) |
| The website, its pages, hosting and security | [`site/CONTEXT.md`](site/CONTEXT.md) |
| Stack and architecture | [ADR 0001](docs/decisions/0001-project-scope-and-stack.md), [ADR 0005](docs/decisions/0005-software-architecture.md), PROPOSAL §9.1 (stack) and §8 (what LLMs may do). Read them before changing the stack |

## Commands at a glance

Each package is tested on its own; there is no root build. Node >= 22.

| Package | Install | Test |
|---|---|---|
| `pipeline/` | `uv sync` | `uv run pytest -q`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy` |
| `design/` | `npm ci` | `npm test`; `npm run build` writes `dist/` |
| `charts/` | `npm ci` in `design/` then `charts/` | `npm test`; `npm run visual` |
| `site/` | `npm ci` in `design/`, `charts/`, then `site/` | `npm test` |

Single JS test: `node --test test/<file>.test.js` from the package folder. Environment notes (cloud network, Chromium, Windows `tzdata`): [`pipeline/CONTEXT.md`](pipeline/CONTEXT.md#environment).
