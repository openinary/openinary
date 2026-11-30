/**
 * The Openinary mark, drawn once for every place it appears: the docs layout
 * (Logo.astro) and the social cards (src/pages/og/_card.ts). Single colour;
 * each place fills it with its own text colour.
 */
import { MARK } from "@openinary/site";

export const logo = {
  /** The drawing's box; callers size it by height and keep the ratio. */
  width: MARK.size,
  height: MARK.size,
  paths: [MARK.body, ...MARK.rays],
};
