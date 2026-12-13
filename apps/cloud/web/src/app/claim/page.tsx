import { ClaimView } from "@/components/claim-view";

// Where an agent account's claim email lands (server lib/agent-provision.ts).
// Outside the (app) group: the visitor has no session yet, claiming is what
// signs them in.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return <ClaimView token={(await searchParams).token ?? ""} />;
}
