"use client";

/**
 * Cloud's Profile, Appearance, General and Members: the shared v3.1 screens
 * (@openinary/dashboard), wired to Better Auth, the team router and the
 * account image routes (apps/cloud/server worker/routes/account.ts).
 */
import {
  AppearanceView,
  Badge,
  Btn,
  ChangeEmailModal,
  GeneralView,
  type MemberRow,
  MembersView,
  ProfileView,
  type RoleKey,
  type SignInRow,
  squareImage,
  defaultWorkspaceName,
} from "@openinary/dashboard";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { openSupport } from "@/components/support";
import { useAccount } from "@/hooks/use-account";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

const SERVER = process.env.NEXT_PUBLIC_SERVER_URL ?? "";

/** Better Auth answers `{ error }` instead of throwing: this throws it. */
async function ok<T extends { error: { message?: string } | null }>(p: Promise<T>, fallback: string): Promise<T> {
  const r = await p;
  if (r.error) throw new Error(r.error.message || fallback);
  return r;
}

/** POSTs to the server's account routes with the session cookie. */
async function post(path: string, body?: Blob | object) {
  const res = await fetch(`${SERVER}${path}`, {
    method: "POST",
    credentials: "include",
    headers: body instanceof Blob ? { "Content-Type": body.type } : body ? { "Content-Type": "application/json" } : undefined,
    body: body instanceof Blob ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(json?.message || "Something went wrong. Try again.");
  }
  return res.status === 204 ? null : res.json();
}

const PROVIDERS = [
  { id: "google", label: "Google", icon: "globe" },
  { id: "github", label: "GitHub", icon: "code" },
] as const;

export function ProfileSettings() {
  const session = authClient.useSession();
  const user = session.data?.user;
  const [changingEmail, setChangingEmail] = useState(false);
  const [linking, setLinking] = useState<string | null>(null);
  const accounts = useQuery({
    queryKey: ["auth", "accounts"],
    enabled: !!user,
    queryFn: async () => (await ok(authClient.listAccounts(), "Couldn't load your sign-in methods")).data,
  });
  const linked = (id: string) => accounts.data?.find((a) => a.providerId === id);

  const signIn: SignInRow[] | undefined =
    user && accounts.data
      ? [
          {
            key: "email",
            icon: "mail",
            label: "Email code",
            detail: <span className="trunc">{user.email}</span>,
          },
          ...PROVIDERS.map((p) => {
            const acc = linked(p.id);
            return {
              key: p.id,
              icon: p.icon,
              label: p.label,
              detail: acc ? <Badge sq="var(--green)">Connected</Badge> : <span>Not connected</span>,
              action: (
                <Btn
                  v="sm"
                  loading={linking === p.id}
                  disabled={!!linking}
                  onClick={async () => {
                    setLinking(p.id);
                    try {
                      if (acc) {
                        await ok(authClient.unlinkAccount({ accountId: acc.id }), `Couldn't disconnect ${p.label}`);
                        await accounts.refetch();
                        toast.success(`${p.label} disconnected`);
                      } else {
                        // Leaves for the provider and comes back here.
                        await ok(
                          authClient.linkSocial({ provider: p.id, callbackURL: `${window.location.origin}/settings/profile` }),
                          `Couldn't connect ${p.label}`,
                        );
                        return;
                      }
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : `Couldn't connect ${p.label}`);
                    }
                    setLinking(null);
                  }}
                >
                  {acc ? "Disconnect" : "Connect"}
                </Btn>
              ),
            };
          }),
        ]
      : undefined;

  const refetchSession = () => session.refetch();

  return (
    <ProfileView
      user={user ? { name: user.name, email: user.email, image: user.image } : undefined}
      onSaveName={async (name) => {
        await ok(authClient.updateUser({ name }), "Couldn't save your name");
        await refetchSession();
      }}
      onAvatar={async (file) => {
        await post("/api/account/avatar", await squareImage(file, 256));
        await refetchSession();
      }}
      onRemoveAvatar={async () => {
        await post("/api/account/avatar/remove");
        await refetchSession();
      }}
      onChangeEmail={() => setChangingEmail(true)}
      signIn={signIn}
      signInError={accounts.isError ? accounts.error.message : null}
      onSignOutOthers={async () => {
        await ok(authClient.revokeOtherSessions(), "Couldn't sign out the other devices");
      }}
    >
      {user && (
        <ChangeEmailModal
          open={changingEmail}
          onOpenChange={setChangingEmail}
          current={user.email}
          sendCode={async (newEmail) => {
            await ok(authClient.emailOtp.requestEmailChange({ newEmail }), "Couldn't send the code");
          }}
          confirm={async (newEmail, otp) => {
            await ok(authClient.emailOtp.changeEmail({ newEmail, otp }), "That code didn't work");
            await refetchSession();
            toast.success(`You now sign in with ${newEmail}`);
          }}
        />
      )}
    </ProfileView>
  );
}

export function AppearanceSettings() {
  return <AppearanceView />;
}

export function GeneralSettings() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const account = useAccount();
  const user = authClient.useSession().data?.user;
  const ws = useQuery(orpc.team.workspace.queryOptions());
  const buckets = useQuery(orpc.bucket.list.queryOptions());
  const rename = useMutation(orpc.team.rename.mutationOptions());
  const setDefault = useMutation(orpc.bucket.setDefault.mutationOptions());
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.team.workspace.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.team.overview.key() }),
    ]);
  const own = !!user && account.loaded && account.current === user.id;
  const canEdit = account.can("member.manage");
  const current = buckets.data?.find((b) => b.isDefault) ?? buckets.data?.[0];

  return (
    <GeneralView
      workspace={ws.data ? { name: ws.data.name ?? (own ? defaultWorkspaceName(user?.name) : "Workspace"), logo: ws.data.logo } : undefined}
      error={ws.isError ? ws.error.message : null}
      onRetry={() => ws.refetch()}
      canEdit={canEdit}
      onSave={async (name) => {
        await rename.mutateAsync({ name });
        await refresh();
      }}
      onLogo={async (file) => {
        await post("/api/account/logo", await squareImage(file, 256));
        await refresh();
      }}
      onRemoveLogo={async () => {
        await post("/api/account/logo/remove");
        await refresh();
      }}
      defaultBucket={{
        buckets: buckets.data,
        current: buckets.data ? (current?.id ?? null) : undefined,
        onPick: async (bucketId) => {
          await setDefault.mutateAsync({ bucketId });
          await queryClient.invalidateQueries({ queryKey: orpc.bucket.list.key() });
        },
        locked: account.can("bucket.manage") ? undefined : "Admins choose it",
      }}
      // Only the owner, on their own account: it is their account.
      onDelete={
        own && account.can("billing")
          ? async () => {
              await post("/api/account/delete", { confirm: ws.data?.name ?? defaultWorkspaceName(user?.name) });
              queryClient.clear();
              router.replace("/");
              window.location.assign("/");
            }
          : undefined
      }
      deleteHint="Files in buckets you connected stay there. Everything Openinary stores for you is deleted now, and you are signed out."
    />
  );
}

const ROLE_HINTS: Record<RoleKey, string> = {
  owner: "Everything, including billing",
  admin: "Members, buckets and API keys",
  member: "Upload, browse and delete media",
  viewer: "Browse and copy links only",
};

const asRole = (r: string | null | undefined): RoleKey =>
  r === "owner" || r === "admin" || r === "viewer" ? r : "member";

export function MembersSettings() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const account = useAccount();
  const me = authClient.useSession().data?.user;
  const team = useQuery(orpc.team.members.queryOptions());
  const ws = useQuery(orpc.team.workspace.queryOptions());
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.team.members.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.team.overview.key() }),
    ]);
  const invite = useMutation(orpc.team.invite.mutationOptions());
  const setRole = useMutation(orpc.team.setRole.mutationOptions());
  const remove = useMutation(orpc.team.remove.mutationOptions());
  const cancel = useMutation(orpc.team.cancelInvitation.mutationOptions());
  const leave = useMutation(orpc.team.leave.mutationOptions());

  const rows: MemberRow[] | undefined = team.data && [
    ...team.data.members.map((m) => ({
      id: m.id ?? m.userId,
      kind: "member" as const,
      name: m.name,
      email: m.email,
      image: m.image,
      // The account's owner is the owner, whatever the plugin row says.
      role: m.userId === account.current ? ("owner" as const) : asRole(m.role === "owner" ? "admin" : m.role),
      status: "Active" as const,
      you: m.userId === me?.id,
    })),
    ...team.data.invitations.map((i) => ({
      id: i.id,
      kind: "invite" as const,
      name: "",
      email: i.email,
      role: asRole(i.role),
      status: "Invited" as const,
      expiresAt: i.expiresAt,
    })),
  ];
  const sendInvite = (email: string, role: RoleKey) =>
    invite.mutateAsync({ email, role: role === "owner" ? "admin" : role });

  return (
    <MembersView
      rows={rows}
      error={team.isError ? team.error.message : null}
      onRetry={() => team.refetch()}
      workspaceName={ws.data?.name ?? null}
      product="cloud"
      canManage={account.can("member.manage")}
      roleHints={ROLE_HINTS}
      seats={team.data?.seats.limit != null ? team.data.seats : null}
      profileHref="/settings/profile"
      onGo={(href) => router.push(href)}
      onMoreSeats={openSupport}
      actions={{
        invite: async (emails, role) => {
          // One by one: the server checks seats and each address on its own.
          const failed: string[] = [];
          for (const email of emails) {
            try {
              await sendInvite(email, role);
            } catch (e) {
              failed.push(`${email}: ${e instanceof Error ? e.message : "not sent"}`);
            }
          }
          await refresh();
          if (failed.length) throw new Error(failed.join(" "));
        },
        setRole: async (row, role) => {
          if (row.kind === "invite") await sendInvite(row.email, role);
          else await setRole.mutateAsync({ memberId: row.id, role: role === "owner" ? "admin" : role });
          await refresh();
        },
        remove: async (row) => {
          await remove.mutateAsync({ memberId: row.id });
          await refresh();
        },
        revoke: async (row) => {
          await cancel.mutateAsync({ invitationId: row.id });
          await refresh();
        },
        resend: async (row) => {
          await sendInvite(row.email, row.role);
          await refresh();
        },
        inviteLink: (row) => `${window.location.origin}/invite/${row.id}`,
        leave: account.current !== me?.id
          ? async () => {
              await leave.mutateAsync({});
              queryClient.clear();
              router.push("/get-started");
            }
          : undefined,
      }}
    />
  );
}
