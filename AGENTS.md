# AGENTS.md

Instructions for coding agents working in this repository.

1. **Start with [`CONTEXT.md`](CONTEXT.md).** It says what the project does, maps every folder, and links each folder's own `CONTEXT.md`, which describes every file in it. Use these maps to find files before searching.
2. **Follow [`CLAUDE.md`](CLAUDE.md) and the `CONTEXT.md` of the package you work in.** `CLAUDE.md` holds the project's non-negotiable rules and routes to each package's map, whose "Rules for working here" say how to work there (the design system rules are in `design/CONTEXT.md`). They apply to every agent, not only Claude Code. This file does not repeat them.
3. **Keep the maps true.** When you add, remove, rename or repurpose a file, update the `CONTEXT.md` of its folder in the same change (and the root map for a new folder). `pipeline/tests/test_context.py` fails otherwise.
