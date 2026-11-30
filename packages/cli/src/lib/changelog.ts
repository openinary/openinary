import { CHANGELOG_PATH, CHANGELOG_URL, parseChangelog } from "@openinary/site/changelog";
import { REPO } from "@openinary/site";
import { GITHUB_API_TIMEOUT_MS } from "../utils/constants.js";
import { compareVersions } from "./versions.js";

export async function fetchChangelog(tag: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${REPO}/${tag}/${CHANGELOG_PATH}`,
      {
        signal: AbortSignal.timeout(GITHUB_API_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export interface ChangelogSection {
  version: string;
  body: string;
}

/** Releases strictly after `from`, up to and including `to`; "Unreleased" is skipped. */
export function sectionsBetween(
  content: string,
  from: string,
  to: string,
): ChangelogSection[] {
  return parseChangelog(content)
    .map((entry) => ({ version: entry.version.replace(/^v/, ""), body: entry.body }))
    .filter(
      (section) =>
        /^\d/.test(section.version) &&
        compareVersions(section.version, from) > 0 &&
        compareVersions(section.version, to) <= 0,
    );
}

export function renderChangelog(
  sections: ChangelogSection[],
  maxLines = 30,
): string {
  if (sections.length === 0) return "No changes found.";

  const lines: string[] = [];
  for (const section of sections) {
    lines.push(`## ${section.version}`, section.body, "");
  }

  const joined = lines.join("\n").trimEnd();
  const allLines = joined.split("\n");
  if (allLines.length <= maxLines) return joined;

  return `${allLines.slice(0, maxLines).join("\n")}\n… (truncated, full changelog: ${CHANGELOG_URL})`;
}
