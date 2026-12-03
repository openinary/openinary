"use client";

import { AuBig, AuBtn, AuHead, AuLink, AuSplit, AuWs, Sk } from "@openinary/dashboard";
import { SITE_URL } from "@openinary/site";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

const roleLabel = (role: string | null | undefined) => (role === "admin" ? "Admin" : "Member");

/**
 * Where an invitation email lands, once signed in (L03b, L03c): AppShell
 * shows the sign-in page first. better-auth then checks the invitation was
 * sent to this verified address. Accepting moves the session into the team,
 * and the onboarding asks the person about themselves (O08).
 *
 * Drawn over the shell, full page, like the signed-out frame it continues.
 */
export function InviteView({ id }: { id: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = authClient.useSession().data;
  const [busy, setBusy] = useState<"accept" | "decline" | "out" | null>(null);

  const invitation = useQuery({
    queryKey: ["invitation", id],
    queryFn: async () => {
      const { data, error } = await authClient.organization.getInvitation({ query: { id } });
      if (error) throw new Error(error.message);
      return data;
    },
    retry: false,
  });
  // Who invited, by name (getInvitation only has their email).
  const preview = useQuery({ ...orpc.team.invitationPreview.queryOptions({ input: { id } }), retry: false });

  const respond = async (action: "accept" | "decline") => {
    setBusy(action);
    const { error } =
      action === "accept"
        ? await authClient.organization.acceptInvitation({ invitationId: id })
        : await authClient.organization.rejectInvitation({ invitationId: id });
    if (error) {
      toast.error(error.message ?? "Something went wrong");
      setBusy(null);
      return;
    }
    // Accepting made the team the active account: every cache is the old one.
    await queryClient.invalidateQueries();
    if (action === "accept") toast.success(`Welcome to ${invitation.data?.organizationName}`);
    router.push("/");
  };

  // Back to the signed-out invitation page, for the right account.
  const signOut = async () => {
    setBusy("out");
    await authClient.signOut();
    await queryClient.invalidateQueries();
    setBusy(null);
  };

  const data = invitation.data;
  const name = data?.organizationName ?? "";
  const email = session?.user.email;
  const foot = <span>© Openinary {new Date().getFullYear()}</span>;

  return (
    <div className="ob-fixed">
      <AuSplit
        title={data ? `Join ${name}` : invitation.isError ? "Invitation unavailable" : "Team invitation"}
        edition="Cloud"
        brandHref={SITE_URL}
        shot="/auth-shot.webp"
        foot={foot}
      >
        {invitation.isPending ? (
          <div aria-busy="true" aria-label="Loading invitation">
            <Sk w={44} h={44} r={12} />
            <div style={{ height: 18 }} />
            <Sk w={180} h={20} />
            <div style={{ height: 8 }} />
            <Sk w={220} h={12} />
            <div className="au-stack" style={{ marginTop: 20 }}>
              <Sk w="100%" h={28} r={6} />
              <Sk w="100%" h={28} r={6} />
            </div>
          </div>
        ) : data ? (
          <>
            <AuWs name={name} size={44} />
            <div style={{ height: 18 }} />
            <AuHead
              title={`Join ${name}`}
              sub={`${preview.data?.inviterName ?? data.inviterEmail} invited you as ${roleLabel(data.role)}.`}
            />
            <div className="au-stack" style={{ marginTop: 20 }}>
              <AuBtn pri loading={busy === "accept"} disabled={!!busy} onClick={() => respond("accept")}>
                Accept invitation
              </AuBtn>
              <AuBtn loading={busy === "decline"} disabled={!!busy} onClick={() => respond("decline")}>
                Decline
              </AuBtn>
            </div>
            <div className="au-row">
              <span className="f trunc">Signed in as {email}</span>
              <AuLink disabled={!!busy} onClick={signOut}>
                Not you?
              </AuLink>
            </div>
          </>
        ) : (
          <>
            <AuBig icon="mail" />
            <AuHead
              title="This invitation isn’t available"
              sub="It expired, was revoked, or went to another address. Ask for a new one."
            />
            <div className="au-stack" style={{ marginTop: 20 }}>
              <AuBtn onClick={() => router.push("/")}>Go to my dashboard</AuBtn>
            </div>
            <div className="au-row">
              <AuLink disabled={!!busy} onClick={signOut}>
                Sign in with another account
              </AuLink>
            </div>
          </>
        )}
      </AuSplit>
    </div>
  );
}
