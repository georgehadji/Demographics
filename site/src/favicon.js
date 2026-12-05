// The favicon (_brand/favicon.svg): a population pyramid of four bars in the accent colour,
// the light value and, under the system's dark setting, the dark value, both from
// design/tokens.json (ADR 0006: the colours are not copied here). Written by `node src/cli.js brand`.
import { hexTokens } from "../../design/src/build.js";

const WIDTHS = [8, 14, 20, 26]; // narrow at the top, wide at the base
const BAR = 5;
const GAP = 2;

export function favicon(tokens = hexTokens()) {
  const bars = WIDTHS.map((w, i) => `<rect x="${16 - w / 2}" y="${3 + i * (BAR + GAP)}" width="${w}" height="${BAR}" rx="1"/>`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>rect{fill:${tokens.light["color-accent"]}}` +
    `@media (prefers-color-scheme:dark){rect{fill:${tokens.dark["color-accent"]}}}</style>${bars.join("")}</svg>\n`
  );
}
