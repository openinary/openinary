"use client";

/**
 * Settings › Members (prototype members(), membersM(), inviteModal(), the
 * member/role/invite menus: H16, H26..H26e). Both products: who is in the
 * workspace, their role and status, pending invites, and the actions a
 * manager has on each. The server checks every action again.
 */
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Menu, MenuItem, MenuLabel, MenuSep, Modal } from "../../overlays";
import { Avatar, Badge, Btn, Chip, cx, I, Meter, More, Sk, Tag } from "../../primitives";
import { useViewport } from "../../viewport";
import { errText } from "./form";
import { SettingsPage } from "./frame";
import { ConfirmModal, PasswordModal } from "./modals";

export type RoleKey = "owner" | "admin" | "member" | "viewer";
export type MemberStatus = "Active" | "Suspended" | "Invited";

export interface MemberRow {
  /** Member id (Cloud), user id (self-hosted) or invitation id. */
  id: string;
  kind: "member" | "invite";
  name: string;
  email: string;
  image?: string | null;
  role: RoleKey;
  status: MemberStatus;
  /** ISO time; null when never seen. */
  lastActive?: string | null;
  /** Invites: when the link stops working (ISO). */
  expiresAt?: string | null;
  you?: boolean;
}

export const ROLE_LABEL: Record<RoleKey, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};

export interface MemberActions {
  /** Returns links to hand over when the product sends no email (self-hosted). */
  invite: (
    emails: string[],
    role: RoleKey,
  ) => Promise<{ links?: { email: string; url: string }[]; desc?: string; note?: string } | void>;
  setRole: (row: MemberRow, role: RoleKey) => Promise<void>;
  remove: (row: MemberRow) => Promise<void>;
  revoke: (row: MemberRow) => Promise<void>;
  /** Cloud: sends the email again. */
  resend?: (row: MemberRow) => Promise<void>;
  /** May make a new link (self-hosted keeps only a hash of the old one). */
  inviteLink?: (row: MemberRow) => string | Promise<string>;
  /** Self-hosted. */
  suspend?: (row: MemberRow) => Promise<void>;
  reactivate?: (row: MemberRow) => Promise<void>;
  setPassword?: (row: MemberRow, password: string) => Promise<void>;
  /** Cloud, for someone on another person's workspace. */
  leave?: () => Promise<void>;
}

const PAGE = 50;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** "Now", "12 min ago", "2 h ago", "12 Nov". */
export function lastActiveText(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  const min = Math.floor((now - t) / 60_000);
  if (min < 5) return "Now";
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  const d = new Date(t);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== new Date(now).getFullYear() && { year: "numeric" }),
  });
}

function expiresText(iso: string | null | undefined) {
  if (!iso) return "Invite pending";
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Invite expired";
  const h = Math.ceil(ms / 3_600_000);
  if (h < 48) return `Expires in ${h} hour${h === 1 ? "" : "s"}`;
  const d = Math.round(h / 24);
  return `Expires in ${d} days`;
}

const copy = async (text: string | Promise<string>, what: string) => {
  try {
    // A ClipboardItem with a promise keeps the click's permission while the text loads (Safari).
    if (typeof text !== "string" && typeof ClipboardItem !== "undefined")
      await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) }),
      ]);
    else await navigator.clipboard.writeText(await text);
    toast.success(`${what} copied`);
  } catch {
    toast.error("Couldn't copy. Your browser blocked the clipboard.");
  }
};

export function MembersView({
  rows,
  error,
  onRetry,
  workspaceName,
  product,
  canManage,
  roleHints,
  seats,
  actions,
  profileHref,
  onGo,
}: {
  rows: MemberRow[] | undefined;
  error?: string | null;
  onRetry?: () => void;
  workspaceName?: string | null;
  product: "cloud" | "self";
  canManage: boolean;
  /** One line per role, in this product's words. */
  roleHints: Record<RoleKey, string>;
  seats?: { used: number; limit: number } | null;
  actions: MemberActions;
  profileHref: string;
  onGo: (href: string) => void;
}) {
  const vp = useViewport();
  const mobile = vp === "mobile";
  const [q, setQ] = useState("");
  const [role, setRole] = useState<RoleKey | "all">("all");
  const [status, setStatus] = useState<MemberStatus | "all">("all");
  const [page, setPage] = useState(0);
  const [inviting, setInviting] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: "remove" | "revoke" | "leave"; row?: MemberRow } | null>(null);
  const [pwFor, setPwFor] = useState<MemberRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (role === "all" || r.role === role) &&
        (status === "all" || r.status === status) &&
        (!needle || r.name.toLowerCase().includes(needle) || r.email.toLowerCase().includes(needle)),
    );
  }, [rows, q, role, status]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);
  const pageRows = shown.slice(at * PAGE, at * PAGE + PAGE);
  const owners = (rows ?? []).filter((r) => r.role === "owner" && r.kind === "member").length;
  const statuses: MemberStatus[] = product === "self" ? ["Active", "Invited", "Suspended"] : ["Active", "Invited"];
  const filtered = role !== "all" || status !== "all" || !!q.trim();

  /** Runs one row action with its toast; the row shows a spinner meanwhile. */
  const act = async (row: MemberRow | null, fn: () => Promise<void>, done: string, fail: string) => {
    setBusy(row?.id ?? "self");
    try {
      await fn();
      toast.success(done);
    } catch (e) {
      toast.error(errText(e, fail));
    } finally {
      setBusy(null);
    }
  };
  const who = (r: MemberRow) => r.name || r.email;

  const roleItems = (row: MemberRow) =>
    (["admin", "member", "viewer"] as const).map((k) => (
      <MenuItem
        key={k}
        checked={row.role === k}
        onSelect={() =>
          row.role !== k &&
          act(
            row,
            () => actions.setRole(row, k),
            row.kind === "invite" ? `Invite sent again as ${ROLE_LABEL[k]}` : `${who(row)} is now ${ROLE_LABEL[k].toLowerCase()}`,
            "Couldn't change the role",
          )
        }
      >
        <span className="sa-role">
          <span>{ROLE_LABEL[k]}</span>
          <span className="f">{roleHints[k]}</span>
        </span>
      </MenuItem>
    ));

  const editable = (r: MemberRow) => canManage && !r.you && r.role !== "owner";

  const rowMenu = (r: MemberRow) => {
    if (r.you)
      return (
        <>
          <MenuItem icon="user" onSelect={() => onGo(profileHref)}>
            Edit your profile
          </MenuItem>
          {r.role === "owner" && product === "cloud" && (
            <>
              <MenuSep />
              <MenuLabel>{owners > 1 ? "You own this workspace" : "You’re the only owner"}</MenuLabel>
              <MenuItem icon="logout" dim disabled>
                Leave workspace
              </MenuItem>
            </>
          )}
          {r.role !== "owner" && actions.leave && (
            <>
              <MenuSep />
              <MenuItem icon="logout" danger onSelect={() => setConfirm({ kind: "leave" })}>
                Leave workspace
              </MenuItem>
            </>
          )}
        </>
      );
    if (r.kind === "invite")
      return (
        <>
          {actions.resend && (
            <MenuItem icon="mail" onSelect={() => act(r, () => actions.resend!(r), `Invite sent again to ${r.email}`, "Couldn't resend the invite")}>
              Resend invite
            </MenuItem>
          )}
          {actions.inviteLink && (
            <MenuItem icon="link" onSelect={() => copy(actions.inviteLink!(r), "Invite link")}>
              Copy invite link
            </MenuItem>
          )}
          {canManage && (
            <>
              <MenuSep />
              <MenuLabel>Role</MenuLabel>
              {roleItems(r)}
              <MenuSep />
              <MenuItem icon="x" danger onSelect={() => setConfirm({ kind: "revoke", row: r })}>
                Revoke invite
              </MenuItem>
            </>
          )}
        </>
      );
    if (!editable(r))
      return (
        <>
          <MenuItem icon="copy" onSelect={() => copy(r.email, "Email")}>
            Copy email
          </MenuItem>
          {r.role === "owner" && <MenuLabel>Owners can’t be changed here</MenuLabel>}
        </>
      );
    return (
      <>
        <MenuLabel>Role</MenuLabel>
        {roleItems(r)}
        <MenuSep />
        {actions.setPassword && (
          <MenuItem icon="key" onSelect={() => setPwFor(r)}>
            Set password…
          </MenuItem>
        )}
        {r.status === "Suspended"
          ? actions.reactivate && (
              <MenuItem icon="refresh" onSelect={() => act(r, () => actions.reactivate!(r), `${who(r)} can sign in again`, "Couldn't reactivate")}>
                Reactivate
              </MenuItem>
            )
          : actions.suspend && (
              <MenuItem icon="lock" onSelect={() => act(r, () => actions.suspend!(r), `${who(r)} is suspended`, "Couldn't suspend")}>
                Suspend
              </MenuItem>
            )}
        <MenuItem icon="trash" danger onSelect={() => setConfirm({ kind: "remove", row: r })}>
          Remove from workspace
        </MenuItem>
      </>
    );
  };

  const statusBadge = (s: MemberStatus) => (
    <Badge dot={{ Active: "var(--green)", Suspended: "var(--ink4)", Invited: "var(--amber)" }[s]}>{s}</Badge>
  );
  const roleCell = (r: MemberRow) =>
    editable(r) ? (
      <Menu align="start" title={`Change role · ${who(r)}`} trigger={<Chip aria-label={`Role: ${ROLE_LABEL[r.role]}`}>{ROLE_LABEL[r.role]}</Chip>}>
        <MenuLabel>Change role</MenuLabel>
        {roleItems(r)}
      </Menu>
    ) : (
      <Badge>{ROLE_LABEL[r.role]}</Badge>
    );
  const moreCell = (r: MemberRow) =>
    busy === r.id ? (
      <span className="more" aria-label="Working">
        <span className="spin sa-spin" />
      </span>
    ) : (
      <Menu title={who(r)} trigger={<More aria-label={`Actions for ${who(r)}`} />}>
        {rowMenu(r)}
      </Menu>
    );
  const pic = (r: MemberRow, size: number) =>
    r.kind === "invite" ? (
      <span className="ficon" style={{ borderRadius: "50%", width: size, height: size }}>
        <I n="mail" s="s" />
      </span>
    ) : (
      <Avatar name={r.name || r.email} image={r.image} size={size} />
    );

  const seatLine =
    seats && Number.isFinite(seats.limit) ? `${seats.used} of ${seats.limit} seat${seats.limit === 1 ? "" : "s"}` : null;
  const empty = error ? (
    <div className="empty sa-empty">
      <span>{error}</span>
      {onRetry && (
        <Btn v="sm" onClick={onRetry}>
          Try again
        </Btn>
      )}
    </div>
  ) : (
    <div className="empty sa-empty">
      <span>{filtered ? "No member matches these filters." : "Nobody here yet."}</span>
      {filtered && (
        <Btn
          v="sm"
          onClick={() => {
            setQ("");
            setRole("all");
            setStatus("all");
          }}
        >
          Clear filters
        </Btn>
      )}
    </div>
  );

  const filterMenus = (
    <>
      <Menu
        align="start"
        title="Role"
        trigger={
          <Chip k="Role" aria-label="Filter by role">
            {role === "all" ? "All" : ROLE_LABEL[role]}
          </Chip>
        }
      >
        {(["all", "owner", "admin", "member", "viewer"] as const).map((k) => (
          <MenuItem key={k} checked={role === k} onSelect={() => (setRole(k), setPage(0))}>
            {k === "all" ? "All roles" : ROLE_LABEL[k]}
          </MenuItem>
        ))}
      </Menu>
      <Menu
        align="start"
        title="Status"
        trigger={
          <Chip k="Status" aria-label="Filter by status">
            {status === "all" ? "All" : status}
          </Chip>
        }
      >
        {(["all", ...statuses] as const).map((k) => (
          <MenuItem key={k} checked={status === k} onSelect={() => (setStatus(k), setPage(0))}>
            {k === "all" ? "All statuses" : k}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
  const search = (
    <label className="search searchf sa-search">
      <I n="search" />
      <input
        className="v31-bare"
        placeholder="Search members"
        aria-label="Search members"
        value={q}
        onChange={(e) => (setQ(e.target.value), setPage(0))}
      />
      {q && (
        <button type="button" className="sa-clear" aria-label="Clear search" onClick={() => setQ("")}>
          <I n="x" s="xs" />
        </button>
      )}
    </label>
  );

  return (
    <SettingsPage
      title="Members"
      className="sa"
      acts={
        canManage && (
          <Btn v="pri" icon="plus" onClick={() => setInviting(true)}>
            {mobile ? "Invite" : "Invite people"}
          </Btn>
        )
      }
    >
      {mobile ? (
        <>
          <div className="toolbar mtools">
            {search}
            <Menu
              title="Filter members"
              trigger={
                <Btn v={cx("ic", (role !== "all" || status !== "all") && "sa-on")} aria-label="Filter members">
                  <I n="filter" />
                </Btn>
              }
            >
              <MenuLabel>Role</MenuLabel>
              {(["all", "owner", "admin", "member", "viewer"] as const).map((k) => (
                <MenuItem key={k} checked={role === k} onSelect={() => setRole(k)}>
                  {k === "all" ? "All roles" : ROLE_LABEL[k]}
                </MenuItem>
              ))}
              <MenuSep />
              <MenuLabel>Status</MenuLabel>
              {(["all", ...statuses] as const).map((k) => (
                <MenuItem key={k} checked={status === k} onSelect={() => setStatus(k)}>
                  {k === "all" ? "All statuses" : k}
                </MenuItem>
              ))}
            </Menu>
          </div>
          {seatLine && seats && (
            <div className="mseats">
              <span>{seatLine} used</span>
              <Meter p={(seats.used / seats.limit) * 100} color="var(--acc)" />
            </div>
          )}
          <div className="tray nohead mlist">
            <div className="tb">
              {!rows && !error
                ? [0, 1, 2].map((i) => (
                    <div key={i} className="tr mrow" aria-hidden>
                      <Sk w={32} h={32} r={16} />
                      <span className="two">
                        <Sk w="50%" h={12} />
                        <Sk w="70%" />
                      </span>
                    </div>
                  ))
                : pageRows.length === 0
                  ? empty
                  : pageRows.map((r) => (
                      <div key={r.id} className="tr mrow">
                        <span className="mav">{pic(r, 32)}</span>
                        <span className="two">
                          <span className="trunc" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span className="trunc">{r.kind === "invite" ? r.email : who(r)}</span>
                            {r.you && <span className="f" style={{ flex: "none" }}>(you)</span>}
                            {r.status === "Invited" && <Tag c="amber">Invited</Tag>}
                            {r.status === "Suspended" && <Tag c="grey">Suspended</Tag>}
                          </span>
                          <span className="f trunc">{r.kind === "invite" ? expiresText(r.expiresAt) : r.email}</span>
                        </span>
                        {editable(r) ? roleCell(r) : <span className="f" style={{ fontSize: 12, flex: "none" }}>{ROLE_LABEL[r.role]}</span>}
                        {moreCell(r)}
                      </div>
                    ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="toolbar">
            {filterMenus}
            {search}
            {seatLine && <span className="f sa-seats">{seatLine}</span>}
          </div>
          <div className="tray sa-members">
            <div className="th">
              <span>Member</span>
              <span>Role</span>
              <span>Status</span>
              <span className="sa-c-last">Last active</span>
              <span />
            </div>
            <div className="tb">
              {!rows && !error
                ? [0, 1, 2].map((i) => (
                    <div key={i} className="tr" aria-hidden>
                      <span className="sa-who">
                        <Sk w={28} h={28} r={14} />
                        <span className="two" style={{ gap: 4 }}>
                          <Sk w={120} h={11} />
                          <Sk w={160} />
                        </span>
                      </span>
                      <Sk w={60} />
                      <Sk w={60} />
                      <span className="sa-c-last">
                        <Sk w={50} />
                      </span>
                      <span />
                    </div>
                  ))
                : pageRows.length === 0
                  ? empty
                  : pageRows.map((r) => (
                      <div key={r.id} className="tr">
                        <span className="sa-who">
                          {pic(r, 28)}
                          <span className="two">
                            <span className="trunc">
                              {r.kind === "invite" ? r.email : who(r)}
                              {r.you && <span className="f"> (you)</span>}
                            </span>
                            <span className="f trunc">{r.kind === "invite" ? expiresText(r.expiresAt) : r.email}</span>
                          </span>
                        </span>
                        <span className="sa-cell">{roleCell(r)}</span>
                        <span className="sa-cell">{statusBadge(r.status)}</span>
                        <span className="sa-cell sa-c-last">
                          {r.kind === "invite" ? (
                            <span className="f">Not yet</span>
                          ) : (
                            <span className="q">{lastActiveText(r.lastActive) ?? (r.lastActive === null && <span className="f">Never</span>)}</span>
                          )}
                        </span>
                        <span className="sa-cell r">{moreCell(r)}</span>
                      </div>
                    ))}
            </div>
            {rows && shown.length > 0 && (
              <div className="tf">
                <span>
                  Showing {at * PAGE + 1}-{at * PAGE + pageRows.length} of {shown.length}
                </span>
                {pages > 1 && (
                  <div className="rows">
                    <div className="pager">
                      <button type="button" aria-label="Previous page" disabled={at === 0} onClick={() => setPage(at - 1)}>
                        <I n="left" s="s" />
                      </button>
                      <span className="num">
                        {at + 1} / {pages}
                      </span>
                      <button type="button" aria-label="Next page" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>
                        <I n="right" s="s" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      <InviteModal
        open={inviting}
        onOpenChange={setInviting}
        roleHints={roleHints}
        seats={seats}
        product={product}
        workspaceName={workspaceName}
        onInvite={actions.invite}
      />
      <ConfirmModal
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm?.kind === "leave"
            ? `Leave ${workspaceName || "this workspace"}?`
            : confirm?.kind === "revoke"
              ? `Revoke the invite to ${confirm.row?.email}?`
              : `Remove ${confirm?.row ? who(confirm.row) : ""}?`
        }
        desc={
          confirm?.kind === "leave"
            ? "You’ll lose access until someone invites you again."
            : confirm?.kind === "revoke"
              ? "The link stops working. You can invite them again later."
              : product === "self"
                ? "Their account is deleted and they can’t sign in. Their files stay."
                : "They lose access to this workspace. Their files stay."
        }
        action={confirm?.kind === "leave" ? "Leave workspace" : confirm?.kind === "revoke" ? "Revoke invite" : "Remove"}
        onConfirm={async () => {
          const c = confirm;
          if (!c) return;
          if (c.kind === "leave") {
            await actions.leave?.();
            toast.success("You left the workspace");
          } else if (c.row) {
            await (c.kind === "revoke" ? actions.revoke : actions.remove)(c.row);
            toast.success(c.kind === "revoke" ? `Invite to ${c.row.email} revoked` : `${who(c.row)} was removed`);
          }
        }}
      />
      {actions.setPassword && (
        <PasswordModal
          open={!!pwFor}
          onOpenChange={(o) => !o && setPwFor(null)}
          title={`Set a password for ${pwFor ? who(pwFor) : ""}`}
          desc="Their other sessions stay signed in. Share the password with them yourself."
          submitLabel="Set password"
          onSubmit={async (pw) => {
            if (!pwFor) return;
            await actions.setPassword!(pwFor, pw);
            toast.success(`Password set for ${who(pwFor)}`);
          }}
        />
      )}
    </SettingsPage>
  );
}

function InviteModal({
  open,
  onOpenChange,
  roleHints,
  seats,
  product,
  workspaceName,
  onInvite,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roleHints: Record<RoleKey, string>;
  seats?: { used: number; limit: number } | null;
  product: "cloud" | "self";
  workspaceName?: string | null;
  onInvite: MemberActions["invite"];
}) {
  const [emails, setEmails] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [role, setRole] = useState<RoleKey>("member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [links, setLinks] = useState<{ email: string; url: string }[] | null>(null);
  const [linksText, setLinksText] = useState<{ desc?: string; note?: string }>({});

  const close = (o: boolean) => {
    if (busy) return;
    onOpenChange(o);
    if (!o) {
      setEmails([]);
      setText("");
      setRole("member");
      setError(null);
      setLinks(null);
    }
  };
  /** Moves what was typed into chips: commas, spaces, semicolons and new lines separate. */
  const commit = (raw = text) => {
    const parts = raw
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (parts.length) setEmails((cur) => [...cur, ...parts.filter((p) => !cur.includes(p))]);
    setText("");
  };
  const all = [...emails, ...(text.trim() ? [text.trim().toLowerCase()] : [])];
  const bad = all.filter((e) => !EMAIL.test(e));
  const good = all.filter((e) => EMAIL.test(e));
  const free = seats && Number.isFinite(seats.limit) ? seats.limit - seats.used : null;
  const over = free !== null ? Math.max(0, good.length - free) : 0;

  const send = async () => {
    commit();
    if (!good.length || bad.length) return;
    setBusy(true);
    setError(null);
    try {
      const res = await onInvite(good, role);
      if (res?.links?.length) {
        setLinks(res.links);
        setLinksText({ desc: res.desc, note: res.note });
      } else {
        toast.success(good.length === 1 ? `Invite sent to ${good[0]}` : `${good.length} invites sent`);
        setBusy(false);
        close(false);
        return;
      }
    } catch (e) {
      setError(errText(e, "Couldn't send the invites"));
    }
    setBusy(false);
  };

  if (links)
    return (
      <Modal
        open={open}
        onOpenChange={close}
        title={links.length === 1 ? "Send this link" : "Send these links"}
        desc={linksText.desc ?? `Each link works once, for the address it names. ${workspaceName ? `They join ${workspaceName}` : "They join"} as ${ROLE_LABEL[role].toLowerCase()}.`}
        foot={
          <Btn v="pri" onClick={() => close(false)}>
            Done
          </Btn>
        }
      >
        {links.map((l) => (
          <div key={l.email}>
            <span className="lbl">{l.email}</span>
            <div className="input keyf sa-link-row">
              <Btn v="sm" icon="copy" onClick={() => copy(l.url, "Invite link")}>
                Copy
              </Btn>
              <span className="mono trunc" style={{ flex: 1, minWidth: 0, fontSize: 12 }}>
                {l.url}
              </span>
            </div>
          </div>
        ))}
        <div className="hint">
          <I n="link" s="s" />
          <span>{linksText.note ?? "You can copy them again later from the member list."}</span>
        </div>
      </Modal>
    );

  return (
    <Modal
      open={open}
      onOpenChange={close}
      title="Invite people"
      desc={product === "self" ? "Each person gets a link to create their account." : undefined}
      foot={
        <>
          <Btn onClick={() => close(false)}>Cancel</Btn>
          <Btn v="pri" loading={busy} disabled={!good.length || bad.length > 0 || over > 0} onClick={send}>
            {good.length > 1 ? `Send ${good.length} invites` : "Send invite"}
          </Btn>
        </>
      }
    >
      <div>
        <label className="lbl" htmlFor="sa-invite-emails">
          Emails
        </label>
        <div
          className={cx("input", "sa-chips", bad.length > 0 && "bad")}
          onClick={(e) => (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus()}
        >
          {emails.map((e) => (
            <span key={e} className={cx("echip", !EMAIL.test(e) && "bad")}>
              {e}
              <button
                type="button"
                aria-label={`Remove ${e}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setEmails((cur) => cur.filter((x) => x !== e));
                }}
              >
                <I n="x" s="xs" />
              </button>
            </span>
          ))}
          <input
            id="sa-invite-emails"
            className="v31-bare"
            autoFocus
            type="email"
            multiple
            autoComplete="off"
            placeholder={emails.length ? "Add more…" : "name@company.com"}
            value={text}
            onChange={(e) => {
              const v = e.target.value;
              if (/[\s,;]/.test(v)) commit(v);
              else setText(v);
            }}
            onPaste={(e) => {
              e.preventDefault();
              commit(text + e.clipboardData.getData("text"));
            }}
            onBlur={() => commit()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (text.trim()) commit();
                else send();
              } else if (e.key === "Backspace" && !text && emails.length) {
                setEmails((cur) => cur.slice(0, -1));
              }
            }}
          />
        </div>
        {bad.length > 0 ? (
          <div className="help sa-err">
            {bad[0]} isn’t a full email address.
          </div>
        ) : error ? (
          <div className="help sa-err" role="alert">
            {error}
          </div>
        ) : (
          <div className="help">Separate addresses with commas or spaces.</div>
        )}
      </div>
      <div>
        <span className="lbl">Role</span>
        <Menu
          align="start"
          title="Role"
          trigger={
            <button type="button" className="input sa-select">
              <span style={{ flex: 1, textAlign: "left" }}>{ROLE_LABEL[role]}</span>
              <I n="updown" s="xs" />
            </button>
          }
        >
          <MenuLabel>Role</MenuLabel>
          {(["admin", "member", "viewer"] as const).map((k) => (
            <MenuItem key={k} checked={role === k} onSelect={() => setRole(k)}>
              <span className="sa-role">
                <span>{ROLE_LABEL[k]}</span>
                <span className="f">{roleHints[k]}</span>
              </span>
            </MenuItem>
          ))}
        </Menu>
      </div>
      {seats && Number.isFinite(seats.limit) && (
        <div className="hint">
          <I n="users" s="s" />
          <span>
            {seats.used} of {seats.limit} seats used.
            {over > 0 && ` ${over === 1 ? "1 invite" : `${over} invites`} would go over.`}
          </span>
        </div>
      )}
    </Modal>
  );
}
