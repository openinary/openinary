import { defineCollection } from "astro:content";
// `z` re-exported from `astro:content` is deprecated; import it from
// `astro/zod` (the pattern nimbus-docs' own schema helpers document).
import { z } from "astro/zod";
import { docsCollection, partialsCollection } from "@cloudflare/nimbus-docs/content";

export const collections = {
  docs: defineCollection(
    docsCollection({
      schemaFields: {
        // Who the page is written for. Unset: both. `human` or `agent` draws
        // a "For humans" / "For AI agents" divider under the page header.
        // Inside a page, <ForAgents> marks where the agent part starts.
        audience: z.enum(["human", "agent"]).optional(),
        // Has a person checked this page? Every page starts as "awaiting"
        // ("AI-generated, not reviewed yet" next to the update date); set `review: reviewed` with
        // `reviewedBy` and `reviewedOn` once someone has.
        review: z.enum(["awaiting", "reviewed"]).default("awaiting"),
        reviewedBy: z.string().optional(),
        reviewedOn: z.coerce.date().optional(),
      },
      // Copied into each page's Markdown frontmatter, so agents see them too.
      markdownFields: ["audience", "review", "reviewedBy", "reviewedOn"],
    }),
  ),
  // Served at /api-reference by its route in src/pages.
  reference: defineCollection(docsCollection({ base: "reference" })),
  partials: defineCollection(partialsCollection()),
};
