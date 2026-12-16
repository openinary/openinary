import { getLogo, getSponsors } from "@/lib/sponsors";

/** A current sponsor's logo. Looked up by id, so this fetches nothing a visitor can choose. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sponsor = (await getSponsors()).find((s) => s.id === id);
  const logo = sponsor && (await getLogo(sponsor).catch(() => null));
  if (!logo) return new Response(null, { status: 404 });
  return new Response(logo.bytes, {
    headers: { "Content-Type": logo.type, "Cache-Control": "public, max-age=3600" },
  });
}
