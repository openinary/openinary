import { getLogo, getSponsors, readmeSvg } from "@/lib/sponsors";

export const dynamic = "force-dynamic";

/** The image in the GitHub README. Short-lived, so GitHub's proxy asks again. */
export async function GET() {
  const sponsors = await Promise.all(
    (await getSponsors()).map(async (sponsor) => {
      const logo = await getLogo(sponsor).catch(() => null);
      return {
        name: sponsor.name,
        logo: logo && `data:${logo.type};base64,${Buffer.from(logo.bytes).toString("base64")}`,
      };
    }),
  );
  return new Response(readmeSvg(sponsors), {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" },
  });
}
