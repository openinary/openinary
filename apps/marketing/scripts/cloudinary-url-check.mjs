// Self-check for the Cloudinary URL converter. Run: pnpm --filter marketing test
import assert from "node:assert/strict";

import { convertCloudinaryUrl as convert } from "../lib/cloudinary-url.ts";

const B = "https://cdn.openinary.dev/b/YOUR_BUCKET/t/";
const C = "https://res.cloudinary.com/acme/";
const url = (input) => {
  const r = convert(input);
  assert.ok(r.ok, `${input}: ${r.error}`);
  return r.url;
};

assert.equal(url(`${C}image/upload/w_400,c_fill/v17/jane.jpg`), `${B}w_400,c_fill/jane.jpg`);
assert.equal(url(`${C}image/upload/v17/a/b/jane.jpg`), `${B}a/b/jane.jpg`);
assert.equal(url(`${C}image/upload/q_auto:good,f_auto/jane.jpg`), `${B}q_auto,f_auto/jane.jpg`);
assert.equal(url(`${C}image/upload/c_auto,w_300/v1/j.jpg`), `${B}c_fill,g_auto,w_300/j.jpg`);
assert.equal(url(`${C}image/upload/w_300,g_north_east/v1/j.jpg`), `${B}w_300,g_north/j.jpg`);
// Chains stay in order, and a group left empty leaves no double slash.
assert.equal(url(`${C}image/upload/w_360,h_360/e_vignette:30/w_120,r_max/v1/j.jpg`), `${B}w_360,h_360/w_120,r_max/j.jpg`);
// A folder that looks like a parameter is still a folder.
assert.equal(url(`${C}image/upload/w_200/my_photos/j.jpg`), `${B}w_200/my_photos/j.jpg`);
assert.equal(url(`${C}image/upload/w_200.jpg`), `${B}w_200.jpg`);
assert.equal(url(`${C}image/upload/s--AbC12--/w_200/v1/j.jpg`), `${B}w_200/j.jpg`);
// Video takes its own, shorter list.
assert.equal(url(`${C}video/upload/w_720,so_2,eo_12,e_fade:1000/v1/t.mp4`), `${B}w_720,so_2,eo_12/t.mp4`);
const r = convert(`${C}image/upload/w_400,e_vignette:30,t_card/v1/j.jpg`);
assert.deepEqual(r.removed.map((n) => n.param), ["e_vignette:30", "t_card"]);
for (const bad of ["", "https://example.com/a.jpg", `${C}image/fetch/https://x.com/a.jpg`]) assert.equal(convert(bad).ok, false, bad);
console.log("cloudinary-url-check: ok");
