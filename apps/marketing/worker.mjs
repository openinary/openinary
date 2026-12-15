// The Worker's entry: OpenNext's own, after the homepage test's draw (lib/homepage-test.ts).
import next from "./.open-next/worker.js";
import { draw, HOME_COOKIE, homeCookie } from "./lib/homepage-test.ts";

const worker = {
  async fetch(request, env, ctx) {
    const version = draw(request.headers);
    if (!version) return next.fetch(request, env, ctx);

    // Next reads the version from the cookie, so the first page already has it.
    const headers = new Headers(request.headers);
    const cookies = headers.get("cookie");
    headers.set("cookie", `${cookies ? `${cookies}; ` : ""}${HOME_COOKIE}=${version}`);
    const page = await next.fetch(new Request(request, { headers }), env, ctx);
    const response = new Response(page.body, page);
    response.headers.append("set-cookie", homeCookie(version, new URL(request.url).hostname));
    return response;
  },
};

export default worker;
