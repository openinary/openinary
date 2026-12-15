/**
 * A deploy deletes the previous version's scripts and styles. A page served
 * just before asks for files that are gone, and Next then shows "This page
 * couldn't load" for good. Reloading gets the new page: at once, then after
 * 3 and 10 seconds while the deploy spreads, and no more within a minute.
 *
 * Inline in <head>, as it has to work when the site's own scripts don't. Kept
 * as a string: a function's source would carry the bundler's helpers with it.
 */
export const reloadOnStaleFiles = `(function () {
  var KEY = "openinary:stale-reload", ours = /\\/_next\\/static\\/.+\\.(js|css)/, going = false;
  function reload() {
    if (going) return;
    going = true;
    try {
      var last = JSON.parse(sessionStorage.getItem(KEY)) || { n: 0, at: 0 };
      var n = Date.now() - last.at < 60000 ? last.n : 0;
      if (n > 2) return;
      sessionStorage.setItem(KEY, JSON.stringify({ n: n + 1, at: Date.now() }));
    } catch (e) {
      return; // Nothing to count with: better one error than an endless reload.
    }
    setTimeout(function () { location.reload(); }, [0, 3000, 10000][n]);
  }
  addEventListener("error", function (e) {
    var el = e.target, gone = el && (el.tagName === "SCRIPT" ? el.src : el.tagName === "LINK" && el.rel === "stylesheet" && el.href);
    if (gone && ours.test(gone) && navigator.onLine) reload();
  }, true);
  // Those that failed before this ran.
  if (performance.getEntriesByType("resource").some(function (r) { return r.responseStatus === 404 && ours.test(r.name); })) reload();
})()`;
