import { getProof } from "@/lib/transparency";

export const dynamic = "force-dynamic";

/** The homepage proof line reads this from the browser, so the page itself stays static. */
export async function GET() {
  return Response.json(await getProof(), { headers: { "Cache-Control": "public, max-age=600" } });
}
