"use client";

import { I, SettingsPage, Table } from "@openinary/dashboard";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountState, Freshness } from "@/components/fields";
import { formatBytes, formatDate } from "@/lib/utils";
import { adminFetch, orpc } from "@/utils/orpc";

const PAGE_SIZE = 50;

export default function UsersPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  // What is actually asked for: a SQL LIKE per keystroke otherwise, and the
  // list flickering through four intermediate answers.
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 250);
    return () => clearTimeout(timer);
  }, [search]);
  // Pages of PAGE_SIZE; a new search starts from the first one.
  const [offset, setOffset] = useState(0);
  useEffect(() => setOffset(0), [query]);

  const { data, isPending, isFetching, dataUpdatedAt, error, refetch } = useQuery(
    orpc.admin.list.queryOptions({
      input: { search: query || undefined, limit: PAGE_SIZE, offset },
      // Refining a search keeps the previous matches, marked as refreshing,
      // instead of emptying the table on every keystroke.
      placeholderData: keepPreviousData,
    }),
  );

  // Storage is asked for after the list: it may have to scan R2 for accounts
  // whose snapshot is stale (GET /admin/storage in worker/app.ts), and the
  // names and states should not wait for that.
  const ids = data?.users.map((account) => account.id) ?? [];
  const { data: storage } = useQuery({
    queryKey: ["admin", "storage-footprint", ids],
    queryFn: () => adminFetch<Record<string, { bytes: number; files: number }>>(`/admin/storage?users=${ids.join(",")}`),
    enabled: ids.length > 0,
  });

  // The fiche reads four upstreams and is the slowest page here: pointing at
  // a row is a good enough guess that it is about to be opened.
  const prefetch = (userId: string) =>
    void queryClient.prefetchQuery(orpc.admin.get.queryOptions({ input: { userId } }));

  type Row = NonNullable<typeof data>["users"][number];
  const size = (a: Row) =>
    storage?.[a.id] ? (
      <span className="num">
        {formatBytes(storage[a.id].bytes)}
        <span className="f"> · {storage[a.id].files.toLocaleString()} files</span>
      </span>
    ) : (
      <span className="f">…</span>
    );

  return (
    <SettingsPage title="Users" acts={<Freshness isFetching={isFetching} updatedAt={dataUpdatedAt} />}>
      <div className="toolbar">
        <label className="searchf" style={{ margin: 0, width: 280, maxWidth: "100%" }}>
          <I n="search" s="s" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by email"
            type="search"
            autoComplete="off"
            aria-label="Search by email"
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: "none", font: "inherit", color: "var(--ink)" }}
          />
        </label>
        {data && (
          <span className="f num" style={{ fontSize: 12 }}>
            {data.total} account{data.total === 1 ? "" : "s"}
          </span>
        )}
        {data && data.total > PAGE_SIZE && (
          <div className="pager" style={{ marginLeft: "auto" }}>
            <button type="button" aria-label="Previous page" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
              <I n="left" s="s" />
            </button>
            <span className="num">
              {offset + 1}-{Math.min(offset + PAGE_SIZE, data.total)} of {data.total}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={offset + PAGE_SIZE >= data.total}
              onClick={() => setOffset(offset + PAGE_SIZE)}
            >
              <I n="right" s="s" />
            </button>
          </div>
        )}
      </div>

      <Table<Row>
        id="admin-users"
        label="Loading accounts"
        loading={isPending}
        skRows={8}
        error={error && !data ? error.message : null}
        onRetry={() => void refetch()}
        rows={data?.users}
        rowKey={(a) => a.id}
        onRow={(a) => router.push(`/users/${a.id}`)}
        empty="No accounts."
        cols={[
          {
            h: "Email",
            w: "minmax(0,1.6fr)",
            cell: (a) => (
              <Link
                href={`/users/${a.id}`}
                className="trunc"
                onMouseEnter={() => prefetch(a.id)}
                onFocus={() => prefetch(a.id)}
              >
                {a.email}
              </Link>
            ),
          },
          { h: "Name", w: "minmax(0,1fr)", cell: (a) => <span className="trunc q">{a.name}</span> },
          { h: "Status", w: "minmax(0,1fr)", cell: (a) => <AccountState user={a} /> },
          { h: "Storage", w: "170px", r: true, cell: size },
          { h: "Joined", w: "150px", r: true, cell: (a) => <span className="f num">{formatDate(a.createdAt)}</span> },
        ]}
        mobile={{
          primary: (a) => a.email,
          sub: [(a) => a.name, (a) => <AccountState user={a} />],
          tr: (a) => (storage?.[a.id] ? formatBytes(storage[a.id].bytes) : "…"),
          trs: (a) => formatDate(a.createdAt),
        }}
      />
    </SettingsPage>
  );
}
