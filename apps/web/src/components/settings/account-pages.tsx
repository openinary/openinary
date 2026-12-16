"use client";

/**
 * Self-hosted Profile, Appearance, General and Members: the shared v3.1
 * screens (@openinary/dashboard), wired to Better Auth (password, admin
 * plugin) and the API's workspace and bucket routes. Images are small data
 * URLs kept in the instance's own database.
 */
import {
  AppearanceView,
  Btn,
  GeneralView,
  type MemberRow,
  MembersView,
  PasswordModal,
  ProfileView,
  type RoleKey,
  type SignInRow,
  squareImageDataUrl,
  useBucketMutations,
  useBuckets,
  useDeliveryBase,
} from "@openinary/dashboard";
import { useOpeninary } from "@openinary/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@/lib/nav";
import { useState } from "react";
import { ownerIdOf, type Role } from "shared/permissions";

import { onboardingStateKey, type OnboardingState, useOnboardingState } from "@/components/onboarding-gate";
import { authClient, useRole, useSession } from "@/lib/auth-client";
import { describeAuthError } from "@/lib/auth-errors";
import { useAuthOptions } from "@/lib/use-auth-options";
import { PASSWORD_ONLY } from "@/lib/validate-auth-config";

/** Better Auth answers `{ error }` instead of throwing: this throws it, in words an admin reads. */
async function ok<T extends { error: { message?: string; code?: string } | null }>(
  p: Promise<T>,
  fallback: string,
  admin = false,
): Promise<T> {
  const r = await p;
  if (r.error) throw new Error(describeAuthError(r.error, fallback, admin ? { context: "admin" } : undefined));
  return r;
}

export function ProfileSettings() {
  const session = useSession();
  const user = session.data?.user;
  const passwordLogin = (useAuthOptions() ?? PASSWORD_ONLY).passwordLogin;
  const [changing, setChanging] = useState(false);
  const accounts = useQuery({
    queryKey: ["auth", "accounts"],
    enabled: !!user,
    queryFn: async () => (await ok(authClient.listAccounts(), "Couldn't load your sign-in methods")).data,
  });
  const hasPassword = accounts.data?.some((a) => a.providerId === "credential");
  const sso = accounts.data?.filter((a) => a.providerId !== "credential") ?? [];

  const signIn: SignInRow[] | undefined =
    user && accounts.data
      ? [
          ...(passwordLogin || hasPassword
            ? [
                {
                  key: "password",
                  icon: "lock",
                  label: "Password",
                  detail: <span>{hasPassword ? "Set" : "Not set"}</span>,
                  action: hasPassword ? (
                    <Btn v="sm" onClick={() => setChanging(true)}>
                      Change password
                    </Btn>
                  ) : undefined,
                },
              ]
            : []),
          ...sso.map((a) => ({
            key: a.id,
            icon: "key",
            label: "Single sign-on",
            detail: <span className="trunc">{a.providerId}</span>,
          })),
        ]
      : undefined;

  return (
    <ProfileView
      user={user ? { name: user.name, email: user.email, image: user.image } : undefined}
      onSaveName={async (name) => {
        await ok(authClient.updateUser({ name }), "Couldn't save your name");
        await session.refetch();
      }}
      onAvatar={async (file) => {
        await ok(authClient.updateUser({ image: await squareImageDataUrl(file, 96) }), "Couldn't save your picture");
        await session.refetch();
      }}
      onRemoveAvatar={async () => {
        await ok(authClient.updateUser({ image: null }), "Couldn't remove your picture");
        await session.refetch();
      }}
      signIn={signIn}
      signInError={accounts.isError ? accounts.error.message : null}
      onSignOutOthers={async () => {
        await ok(authClient.revokeOtherSessions(), "Couldn't sign out the other devices");
      }}
    >
      <PasswordModal
        open={changing}
        onOpenChange={setChanging}
        title="Change password"
        needsCurrent
        submitLabel="Change password"
        onSubmit={async (newPassword, currentPassword) => {
          await ok(
            authClient.changePassword({
              newPassword,
              currentPassword: currentPassword ?? "",
              revokeOtherSessions: true,
            }),
            "Couldn't change your password",
          );
        }}
      />
    </ProfileView>
  );
}

export function AppearanceSettings() {
  return <AppearanceView />;
}

type Workspace = NonNullable<OnboardingState["workspace"]>;

export function GeneralSettings() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const queryClient = useQueryClient();
  const state = useOnboardingState();
  const buckets = useBuckets();
  const { makeDefault } = useBucketMutations();
  const delivery = useDeliveryBase();
  const saved: Workspace | undefined = state.data ? (state.data.workspace ?? { name: "", logo: null }) : undefined;

  const save = async (next: Workspace) => {
    const res = await fetch(`${apiBaseUrl}/onboarding/workspace`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.message || body?.error || "Couldn't save the workspace");
    // The sidebar reads the workspace from this query.
    queryClient.setQueryData<OnboardingState>(
      onboardingStateKey(apiBaseUrl),
      (current) => current && { ...current, workspace: body.workspace },
    );
  };
  const env = buckets.data?.find((b) => b.isDefault && b.source === "env");

  return (
    <GeneralView
      workspace={saved && { name: saved.name || "Workspace", logo: saved.logo }}
      error={state.isError ? state.error.message : null}
      onRetry={() => state.refetch()}
      canEdit
      onSave={(name) => save({ name, logo: saved?.logo ?? null })}
      onLogo={async (file) => save({ name: saved?.name || "Workspace", logo: await squareImageDataUrl(file, 128) })}
      onRemoveLogo={() => save({ name: saved?.name || "Workspace", logo: null })}
      defaultBucket={{
        buckets: buckets.data,
        current: buckets.data ? (buckets.data.find((b) => b.isDefault)?.id ?? null) : undefined,
        onPick: async (id) => {
          await makeDefault.mutateAsync(id);
        },
        locked: env ? `${env.name}, set in .env` : undefined,
      }}
      publicUrl={delivery}
    />
  );
}

const ROLE_HINTS: Record<RoleKey, string> = {
  owner: "Everything, and only they can change their own account",
  admin: "Members, settings and API keys",
  member: "Upload, browse and delete media",
  viewer: "Browse and copy links only",
};

type InviteView = { id: string; email: string; role: string; expiresAt: number; state: string };

export function MembersSettings() {
  const router = useRouter();
  const { apiBaseUrl, fetch } = useOpeninary();
  const me = useSession().data?.user;
  const role = useRole();
  const passwordLogin = (useAuthOptions() ?? PASSWORD_ONLY).passwordLogin;
  const users = useQuery({
    queryKey: ["admin", "users"],
    queryFn: async () => (await ok(authClient.admin.listUsers({ query: { limit: 1000 } }), "Couldn't load the members", true)).data!.users,
  });
  const api = async <T,>(path: string, method = "GET", body?: unknown): Promise<T> => {
    const res = await fetch(`${apiBaseUrl}/invitations${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.message || json?.error || "Something went wrong. Try again.");
    return json as T;
  };
  const invites = useQuery({
    queryKey: ["invitations"],
    enabled: role === "admin",
    queryFn: () => api<{ invitations: InviteView[] }>("").then((r) => r.invitations),
  });
  const ws = useOnboardingState().data?.workspace;
  const owner = users.data && ownerIdOf(users.data);
  const refresh = () => Promise.all([users.refetch(), invites.refetch()]);
  const linkOf = (token: string) => `${window.location.origin}/invite/${token}`;
  const asRole = (r: RoleKey): Role => (r === "owner" ? "admin" : r);
  const invite = (email: string, r: RoleKey) =>
    api<{ token: string }>("", "POST", { email, role: asRole(r) }).then((x) => linkOf(x.token));

  const rows: MemberRow[] | undefined = users.data && [
    ...users.data.map((u): MemberRow => ({
      id: u.id,
      kind: "member" as const,
      name: u.name,
      email: u.email,
      image: u.image,
      role: u.id === owner ? ("owner" as const) : u.role === "admin" || u.role === "viewer" ? u.role : ("member" as const),
      status: u.banned ? ("Suspended" as const) : ("Active" as const),
      you: u.id === me?.id,
    })),
    ...(invites.data ?? []).map((i): MemberRow => ({
      id: i.id,
      kind: "invite" as const,
      name: "",
      email: i.email,
      role: (i.role === "admin" || i.role === "viewer" ? i.role : "member") as RoleKey,
      status: "Invited" as const,
      expiresAt: new Date(i.expiresAt).toISOString(),
    })),
  ];

  return (
    <MembersView
      rows={rows}
      error={users.isError ? users.error.message : invites.isError ? invites.error.message : null}
      onRetry={refresh}
      workspaceName={ws?.name ?? null}
      product="self"
      canManage={role === "admin"}
      roleHints={ROLE_HINTS}
      profileHref="/settings/profile"
      onGo={(href) => router.push(href)}
      actions={{
        // No mail on a self-hosted instance: the admin hands each link over.
        invite: async (emails, r) => {
          const failed: string[] = [];
          const links: { email: string; url: string }[] = [];
          for (const email of emails) {
            try {
              links.push({ email, url: await invite(email, r) });
            } catch (e) {
              failed.push(`${email}: ${e instanceof Error ? e.message : "not invited"}`);
            }
          }
          await refresh();
          if (!links.length) throw new Error(failed.join(" "));
          return {
            links,
            desc: `Each link works once, for 7 days. They join ${ws?.name || "this instance"} as ${r === "admin" ? "an" : "a"} ${r}.`,
            note: [
              "Copying a link again from the list makes a new one, and the old one stops working.",
              failed.length ? `Not invited: ${failed.join(" ")}` : "",
            ]
              .filter(Boolean)
              .join(" "),
          };
        },
        inviteLink: (row) => api<{ token: string }>(`/${row.id}/regenerate`, "POST").then((x) => linkOf(x.token)),
        setRole: async (row, r) => {
          if (row.kind === "invite") {
            // A new invitation with the new role; the old link stops working.
            await navigator.clipboard.writeText(await invite(row.email, r)).catch(() => undefined);
          } else {
            await ok(authClient.admin.setRole({ userId: row.id, role: asRole(r) }), "Couldn't change the role", true);
          }
          await refresh();
        },
        revoke: async (row) => {
          await api(`/${row.id}`, "DELETE");
          await refresh();
        },
        remove: async (row) => {
          await ok(authClient.admin.removeUser({ userId: row.id }), "Couldn't remove this member", true);
          await refresh();
        },
        suspend: async (row) => {
          await ok(authClient.admin.banUser({ userId: row.id }), "Couldn't suspend this member", true);
          await refresh();
        },
        reactivate: async (row) => {
          await ok(authClient.admin.unbanUser({ userId: row.id }), "Couldn't reactivate this member", true);
          await refresh();
        },
        setPassword: passwordLogin
          ? async (row, newPassword) => {
              await ok(authClient.admin.setUserPassword({ userId: row.id, newPassword }), "Couldn't set the password", true);
            }
          : undefined,
      }}
    />
  );
}
