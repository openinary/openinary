import { describe, expect, it } from "vitest";
import { renderChangelog, sectionsBetween } from "./changelog.js";

// The shape of apps/docs/changelog.mdx, which `upgrade` fetches at the tag.
const FIXTURE = `---
title: "Changelog"
---

<Update label="Unreleased" description="Unreleased" tags={["Feature"]}>
  ## New features

**Not shipped yet**, still on main.
</Update>

<Update label="November 25, 2026" description="v0.10.0" tags={["Feature", "Fix"]}>
  ## New features

**Single sign-on**, with any OIDC provider.
</Update>

<Update label="November 16, 2026" description="v0.9.0" tags={["Improvement"]}>
  ## Improvements

**The docs moved to openinary.dev/docs**
</Update>

<Update label="November 1, 2026" description="v0.8.0" tags={["Fix"]}>
  ## Bug fixes

- **Thumbnails** work again.
</Update>
`;

describe("sectionsBetween", () => {
  it("returns only releases strictly after `from` and up to `to`, without the v", () => {
    const sections = sectionsBetween(FIXTURE, "0.8.0", "0.10.0");
    expect(sections.map((s) => s.version)).toEqual(["0.10.0", "0.9.0"]);
    expect(sections[0].body).toContain("Single sign-on");
  });

  it("returns nothing when already at the target version", () => {
    expect(sectionsBetween(FIXTURE, "0.10.0", "0.10.0")).toEqual([]);
  });

  it("skips Unreleased when upgrading from an unpinned baseline", () => {
    const sections = sectionsBetween(FIXTURE, "0.0.0", "0.10.0");
    expect(sections.map((s) => s.version)).toEqual(["0.10.0", "0.9.0", "0.8.0"]);
  });
});

describe("renderChangelog", () => {
  it("reports no changes for an empty section list", () => {
    expect(renderChangelog([])).toBe("No changes found.");
  });

  it("truncates long output and links to the full changelog", () => {
    const sections = Array.from({ length: 10 }, (_, i) => ({
      version: `0.${i}.0`,
      body: "line one\nline two\nline three",
    }));
    const rendered = renderChangelog(sections, 10);
    expect(rendered.split("\n").length).toBeLessThanOrEqual(11);
    expect(rendered).toContain("openinary.dev/changelog");
  });
});
