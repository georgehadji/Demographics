# publish/

Data releases (IMPLEMENTATION-PLAN Δ6). The `Publish` workflow builds the product from the snapshots, packages it with `grpop-publish` and deposits it on Zenodo, which gives the DOI.

- **Reads:** the data product built from the snapshots, `CHANGELOG.md`.
- **Writes:** a zip deposited on Zenodo (a DOI), and a GitHub release `data-v<version>`.
- **Human check:** the `sandbox` deposit, then the editor's approval of the `zenodo` environment.

| File | What it does |
|---|---|
| `CHANGELOG.md` | Every data release, newest first; the entry of the published version goes into the release |
