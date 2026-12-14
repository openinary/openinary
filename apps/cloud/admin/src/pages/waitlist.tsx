"use client";

import { SettingsPage, Table } from "@openinary/dashboard";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/lib/nav";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/confirm-action";
import { Freshness } from "@/components/fields";
import { formatDate } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

export default function WaitlistPage() {
  const queryClient = useQueryClient();
  const query = orpc.admin.waitlist.queryOptions();
  const { data, isPending, isFetching, dataUpdatedAt, error, refetch } = useQuery(query);

  const openAccount = useMutation({
    mutationFn: (input: { email: string; name: string }) => orpc.admin.createUser.call(input),
    // The account exists either way; only the email can have gone missing,
    // and that is worth saying rather than reporting a flat success.
    onSuccess: ({ emailSent }) => {
      if (emailSent) toast.success("Account created, sign-in link sent");
      else toast.warning("Account created, but the sign-in link didn't send. They can request a code from the sign-in form.");
      queryClient.invalidateQueries({ queryKey: query.queryKey });
    },
  });

  type Person = NonNullable<typeof data>[number];
  const action = (person: Person) =>
    // Already opened: the same person must not get a second account.
    person.userId ? (
      <Link href={`/users/${person.userId}`}>
        <span className="f admin-quiet">Has an account</span>
      </Link>
    ) : (
      <ConfirmAction
        label="Create account"
        trigger="sm"
        disabled={!person.email || openAccount.isPending}
        title={`Open an account for ${person.email}?`}
        description="Creates the account and emails them a way in. This reaches a real inbox."
        consequences={[
          "The account is created on the free plan and signs in by email, without a password.",
          "A sign-in link is emailed to them straight away, valid for 24 hours.",
          "No paid plan is attached: choosing and paying for one is theirs to do, with their own card.",
        ]}
        confirmLabel="Create account"
        onConfirm={async () => {
          if (!person.email) return;
          // Attio can hold a record with no name; the account still needs
          // one, and the local part is the best guess available.
          await openAccount.mutateAsync({ email: person.email, name: person.name ?? person.email.split("@")[0] });
        }}
      />
    );

  return (
    <SettingsPage title="Waitlist" acts={<Freshness isFetching={isFetching} updatedAt={dataUpdatedAt} />}>
      <Table<Person>
        id="admin-waitlist"
        label="Loading the waitlist"
        loading={isPending}
        error={error && !data ? error.message : null}
        onRetry={() => void refetch()}
        rows={data}
        rowKey={(p) => p.recordId}
        empty="Nothing on the waitlist, or ATTIO_API_KEY isn't set on the server."
        cols={[
          { h: "Email", w: "minmax(0,1.6fr)", cell: (p) => <span className="trunc">{p.email ?? "No email"}</span> },
          { h: "Name", w: "minmax(0,1fr)", cell: (p) => <span className="trunc q">{p.name ?? "-"}</span> },
          { h: "Requested", w: "160px", cell: (p) => <span className="f num">{formatDate(p.createdAt)}</span> },
          { h: "Account", w: "150px", r: true, cell: action },
        ]}
        mobile={{
          primary: (p) => p.email ?? "No email",
          sub: [(p) => p.name ?? undefined, (p) => formatDate(p.createdAt)],
          act: action,
        }}
      />
    </SettingsPage>
  );
}
