"use client";

import { Btn, Chip, I, Menu, MenuItem, SettingsPage, Table } from "@openinary/dashboard";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AccountState, Freshness } from "@/components/fields";
import { formatAgo, formatBytes, formatDate } from "@/lib/utils";
import { adminFetch, orpc } from "@/utils/orpc";
import { Link, useRouter, useSearchParams } from "@/lib/nav";

const PAGE_SIZE = 50;

/**
 * The list's filters, one menu each, in the URL so the back button from an
 * account returns to the same list. The first option is the default and is
 * left out of the URL. Server side: listFilters in apps/cloud/server
 * worker/rpc/admin.ts.
 */
const FILTERS = {
  status: {
    label: "Status",
    options: { any: "Any", active: "Active", suspended: "Suspended", banned: "Banned", agent: "Unclaimed agent" },
  },
  seen: {
    label: "Last seen",
    options: { any: "Any time", "24h": "Last 24 h", "7d": "Last 7 days", "30d": "Last 30 days", inactive: "Not in 30 days" },
  },
  joined: {
    label: "Joined",
    options: { any: "Any time", "24h": "Last 24 h", "7d": "Last 7 days", "30d": "Last 30 days" },
  },
  apiKey: { label: "API key", options: { any: "Any", yes: "Has one", no: "None" } },
  verified: { label: "Email", options: { any: "Any", yes: "Verified", no: "Not verified" } },
  sort: { label: "Sort", options: { joined: "Newest first", seen: "Recently seen" } },
} as const;
type Filter = keyof typeof FILTERS;
type Value<F extends Filter> = keyof (typeof FILTERS)[F]["options"];
const first = <F extends Filter>(f: F) => Object.keys(FILTERS[f].options)[0] as Value<F>;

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
  const params = useSearchParams();
  const value = <F extends Filter>(f: F): Value<F> => {
    const v = params.get(f);
    return v && v in FILTERS[f].options ? (v as Value<F>) : first(f);
  };
  const filters = {
    status: value("status"),
    seen: value("seen"),
    joined: value("joined"),
    apiKey: value("apiKey"),
    verified: value("verified"),
    sort: value("sort"),
  };
  const setFilter = (f: Filter, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v === null || v === first(f)) next.delete(f);
    else next.set(f, v);
    router.replace(next.size ? `/?${next}` : "/");
  };
  const narrowed = (Object.keys(FILTERS) as Filter[]).filter((f) => f !== "sort" && filters[f] !== first(f));

  const [offset, setOffset] = useState(0);
  const filterKey = params.toString();
  useEffect(() => setOffset(0), [query, filterKey]);

  const { data, isPending, isFetching, dataUpdatedAt, error, refetch } = useQuery(
    orpc.admin.list.queryOptions({
      input: { search: query || undefined, ...filters, limit: PAGE_SIZE, offset },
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
            placeholder="Search by email or name"
            type="search"
            autoComplete="off"
            aria-label="Search by email or name"
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: "none", font: "inherit", color: "var(--ink)" }}
          />
        </label>
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Menu
            key={f}
            align="start"
            title={FILTERS[f].label}
            trigger={
              <Chip k={FILTERS[f].label} className={narrowed.includes(f) ? "on" : undefined}>
                {FILTERS[f].options[filters[f] as never]}
              </Chip>
            }
          >
            {Object.entries(FILTERS[f].options).map(([v, label]) => (
              <MenuItem key={v} checked={filters[f] === v} onSelect={() => setFilter(f, v)}>
                {label}
              </MenuItem>
            ))}
          </Menu>
        ))}
        {narrowed.length > 0 && (
          <Btn v="ghost sm" icon="x" onClick={() => narrowed.forEach((f) => setFilter(f, null))}>
            Clear
          </Btn>
        )}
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
        empty={narrowed.length || query ? "No account matches these filters." : "No accounts."}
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
          { h: "Status", w: "minmax(0,1fr)", cell: (a) => <AccountState user={a} /> },
          {
            h: "Last seen",
            w: "100px",
            r: true,
            // Own sessions only: impersonating does not count (server listFilters).
            cell: (a) => (
              <span className={a.lastSeen ? "q num" : "f"} title={a.lastSeen ? formatDate(a.lastSeen) : "No session on record"}>
                {formatAgo(a.lastSeen)}
              </span>
            ),
          },
          {
            h: "Keys",
            w: "56px",
            r: true,
            cell: (a) => <span className={a.apiKeys ? "q num" : "f"}>{a.apiKeys || "-"}</span>,
          },
          { h: "Storage", w: "170px", r: true, cell: size },
          { h: "Joined", w: "150px", r: true, cell: (a) => <span className="f num">{formatDate(a.createdAt)}</span> },
        ]}
        mobile={{
          primary: (a) => a.email,
          sub: [(a) => <AccountState user={a} />, (a) => (a.lastSeen ? `Seen ${formatAgo(a.lastSeen)}` : "Never seen")],
          tr: (a) => (storage?.[a.id] ? formatBytes(storage[a.id].bytes) : "…"),
          trs: (a) => formatDate(a.createdAt),
        }}
      />
    </SettingsPage>
  );
}
