/**
 * The changelog is apps/docs/changelog.mdx: one `<Update label description tags>`
 * block per release. openinary.dev/changelog renders it and `openinary upgrade`
 * fetches it at the release tag, both through this parser.
 */

import { SITE_URL } from "./index";

export const CHANGELOG_PATH = "apps/docs/changelog.mdx";
export const CHANGELOG_URL = `${SITE_URL}/changelog`;

export type ChangelogEntry = {
  /** `label`: the release date, or "Unreleased". */
  date: string;
  /** `description`: the version ("v0.10.0"), or "Unreleased". */
  version: string;
  tags: string[];
  /** The Markdown between the tags, trimmed. */
  body: string;
};

const UPDATE = /<Update\b([^>]*)>([\s\S]*?)<\/Update>/g;

function attr(attrs: string, name: string): string | undefined {
  for (const [, key, value] of attrs.matchAll(/\b(\w+)="([^"]*)"/g)) {
    if (key === name) return value;
  }
  return undefined;
}

export function parseChangelog(mdx: string): ChangelogEntry[] {
  return [...mdx.matchAll(UPDATE)].map(([, attrs, body]) => ({
    date: attr(attrs, "label") ?? "",
    version: attr(attrs, "description") ?? "",
    tags: [...(attrs.match(/\btags=\{\[([^\]]*)\]\}/)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]),
    body: body.trim(),
  }));
}
