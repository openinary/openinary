import { agentsText, getSponsors } from "@/lib/sponsors";

export const dynamic = "force-dynamic";

/** What the openinary skill and the docs send agents to when a server or a bucket is still to be chosen. */
export async function GET() {
  return new Response(`# Servers and storage for Openinary\n\n${agentsText(await getSponsors())}`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
