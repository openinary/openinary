// The homepage test's draw: who gets one, who keeps theirs, who isn't counted.
import assert from "node:assert/strict";

import { draw, drawnVersion, exposure, heatmapUrl, homeCookie, homeRewrites, previewCookie } from "../lib/homepage-test.ts";

const page = (cookie) => new Headers({ "sec-fetch-dest": "document", ...(cookie ? { cookie } : {}) });

assert.deepEqual([0, 0.34, 0.67, 0.999].map((r) => draw(page(), r)), ["precedente", "marketing", "developpeur", "developpeur"]);
assert.equal(draw(new Headers()), null, "a crawler is not drawn");
assert.equal(draw(new Headers({ "sec-fetch-dest": "empty" })), null, "nor is a fetch");
assert.equal(draw(page("a=1; openinary_home=marketing")), null, "a drawn browser keeps its version");
assert.equal(draw(page("openinary_home=developpeur.preview")), null, "so does a preview");
assert.ok(draw(page("openinary_home=nope")), "an unknown value is drawn again");
assert.ok(draw(page("x_openinary_home=marketing")), "another cookie's name doesn't count");

assert.equal(drawnVersion("a=1; openinary_home=marketing; b=2"), "marketing");
assert.equal(drawnVersion("openinary_home=marketing.preview"), null, "a preview is not counted");
assert.equal(drawnVersion(""), null);

assert.deepEqual(exposure("/", "openinary_home=developpeur"), { $feature_flag: "homepage-test", $feature_flag_response: "developpeur" });
assert.equal(exposure("/pricing", "openinary_home=developpeur"), null, "only the page under test");
assert.equal(exposure("/", "openinary_home=marketing.preview"), null, "a preview is not exposed");
assert.equal(exposure("/", ""), null);

const at = (path) => new URL(path, "https://openinary.dev");
assert.match(previewCookie(at("/?home=developpeur"), "openinary_home=precedente"), /^openinary_home=developpeur\.preview;/);
assert.equal(previewCookie(at("/"), ""), null);
assert.match(previewCookie(at("/home-2"), ""), /^openinary_home=marketing\.preview;/);
assert.equal(previewCookie(at("/home-2"), "openinary_home=developpeur"), null, "a drawn visitor stays counted");

assert.equal(heatmapUrl("https://openinary.dev/?ref=x#plans", "marketing"), "https://openinary.dev/?home=marketing");
assert.equal(heatmapUrl("https://openinary.dev/?utm_source=winkfold&utm_medium=sponsor", "precedente"), "https://openinary.dev/?home=precedente&utm_source=winkfold");
assert.equal(heatmapUrl("https://openinary.dev/pricing?a=1", "marketing"), "https://openinary.dev/pricing?a=1");

assert.match(homeCookie("precedente", "www.openinary.dev"), /Domain=openinary\.dev; Secure$/);
assert.doesNotMatch(homeCookie("precedente", "localhost"), /Domain|Secure/);

// Next's own matching: the first rewrite whose every condition holds.
const shown = (query, cookie) =>
  homeRewrites.find(({ has, missing = [] }) => {
    const holds = (c) => {
      const got = c.type === "query" ? new URLSearchParams(query).get(c.key) : cookie;
      return got != null && (!c.value || got.match(`^(?:${c.value})$`) != null);
    };
    return has.every(holds) && !missing.some(holds);
  })?.destination;
assert.deepEqual(["precedente", "marketing", "developpeur.preview", "marketingX", null].map((c) => shown("", c)), [undefined, "/home-2", "/home-3", undefined, undefined]);
const winkfold = "utm_source=winkfold&utm_medium=sponsor";
assert.deepEqual(["precedente", "marketing", "developpeur", null].map((c) => shown(winkfold, c)), ["/lp/winkfold", "/home-2/winkfold", "/home-3/winkfold", "/lp/winkfold"]);
assert.equal(shown(`${winkfold}&home=precedente`, "marketing"), "/lp/winkfold", "the asked version wins");
assert.equal(shown("home=developpeur", "marketing"), "/home-3");

console.log("homepage-test-check: ok");
