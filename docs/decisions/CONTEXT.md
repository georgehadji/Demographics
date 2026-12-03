# docs/decisions/

Architecture decision records (ADR), dated. A new decision is a new file, copied from `_template.md` with the next number.

| File | What it does |
|---|---|
| `_template.md` | The shape of every ADR (date, status, context, decision, alternatives rejected): copy it for a new decision |
| `0001-project-scope-and-stack.md` | Scope (static output, no server) and stack |
| `0002-governance-naming-licensing.md` | Governance, naming and licences |
| `0003-project-name.md` | The name Κοόρτες / Kohortes |
| `0004-municipal-level-go-no-go.md` | Whether and how to go below NUTS 3 (municipalities, small-area estimation) |
| `0005-software-architecture.md` | Layers L1-L6, the paradigm and patterns per module, Quarto for site and reports |
| `0006-single-source-of-truth.md` | Every fact has exactly one home; the table of homes |
| `0007-uncertainty-intervals.md` | Interval bounds as rows: the `interval` column of the provenance contract |
| `0008-europop-variants.md` | EUROPOP2025: the baseline is `projected`, each sensitivity test a `scenario` with its `scenario_id` |
| `0009-multi-source-provenance.md` | A derived value from several tables: `dataset_code` joins their codes with `+`, numerator first; the manifest keeps every snapshot |
| `0010-website-without-tier-or-ai-page.md` | The website shows no review-tier line and no AI-use page; nothing is presented as reviewed |
