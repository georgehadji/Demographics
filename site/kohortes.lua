-- Shortcodes that read the data product through src/cli.js (ADR 0005: the gateway for
-- values). A missing or unprovenanced value makes node exit non-zero, pandoc.pipe raises,
-- and the render fails.
--   {{< fact population EL 2024 >}}            optional sex and age after the period
--   {{< chart fertility.json >}}       a spec relative to site/
--   {{< locator geometry_el_nuts2 EL30 >}}   the regions as links; the focus is optional
--   {{< cohort population population_projection 2050 >}}   the cohort finder (src/cohort.js)
local cli = quarto.utils.resolve_path("src/cli.js")

local function run(command, args)
  local argv = { cli, command }
  for _, a in ipairs(args) do
    argv[#argv + 1] = pandoc.utils.stringify(a)
  end
  return pandoc.pipe("node", argv, "")
end

return {
  fact = function(args)
    return pandoc.RawInline("html", run("fact", args))
  end,
  chart = function(args)
    return pandoc.RawBlock("html", run("chart", args))
  end,
  locator = function(args)
    return pandoc.RawBlock("html", run("locator", args))
  end,
  cohort = function(args)
    return pandoc.RawBlock("html", run("cohort", args))
  end,
}
