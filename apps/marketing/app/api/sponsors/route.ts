import { getSponsors, SPONSOR_PLACES, type Sponsor } from "@/lib/sponsors";

export const dynamic = "force-dynamic";

/** Who is sponsoring now: read by the footer and by the docs (a static site). */
export async function GET() {
  const sponsors: Sponsor[] = (await getSponsors()).map(({ id, name, url, tagline }) => ({ id, name, url, tagline }));
  return Response.json(
    { sponsors, open: Math.max(0, SPONSOR_PLACES - sponsors.length) },
    // Not cached in the browser: the list already is (lib/sponsors.ts), and a
    // sponsor who has just paid looks for their logo. Public data, and the
    // docs' dev server is another origin.
    { headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } },
  );
}
