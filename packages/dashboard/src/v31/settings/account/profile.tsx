"use client";

/**
 * Settings › Profile (prototype profile(), H13 / H13s): avatar, name, email,
 * how this person signs in, and their other sessions. Both products; each
 * passes its own data and actions, and its own sign-in rows.
 */
import { useState } from "react";
import { toast } from "sonner";

import { Avatar, Btn, I, Sec, Sk } from "../../primitives";
import { errText, PickImage, TextField } from "./form";
import { SettingsPage } from "./frame";

export interface ProfileUser {
  name: string;
  email: string;
  image?: string | null;
}

export interface SignInRow {
  key: string;
  icon: string;
  label: string;
  detail: React.ReactNode;
  action?: React.ReactNode;
}

const NAME_MAX = 80;

export function ProfileView({
  user,
  onSaveName,
  onAvatar,
  onRemoveAvatar,
  onChangeEmail,
  signIn,
  signInError,
  onSignOutOthers,
  children,
}: {
  /** Undefined while the session loads. */
  user: ProfileUser | undefined;
  onSaveName: (name: string) => Promise<void>;
  onAvatar: (file: File) => Promise<void>;
  onRemoveAvatar: () => Promise<void>;
  /** Shows "Change" in the email field. */
  onChangeEmail?: () => void;
  /** Undefined while loading. */
  signIn: SignInRow[] | undefined;
  signInError?: string | null;
  onSignOutOthers: () => Promise<void>;
  /** The product's modals (change email, change password). */
  children?: React.ReactNode;
}) {
  // Null = untouched: the field follows the saved name until it is edited.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState<"up" | "rm" | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const name = draft ?? user?.name ?? "";
  const trimmed = name.trim();
  const dirty = !!user && draft !== null && trimmed !== user.name;
  const invalid = draft !== null && !trimmed;

  const save = async () => {
    if (!dirty || invalid) return;
    setSaving(true);
    try {
      await onSaveName(trimmed);
      setDraft(null);
      toast.success("Profile saved");
    } catch (error) {
      toast.error(errText(error, "Couldn't save your profile"));
    } finally {
      setSaving(false);
    }
  };

  const avatar = async (run: () => Promise<void>, kind: "up" | "rm", done: string) => {
    setAvatarBusy(kind);
    try {
      await run();
      toast.success(done);
    } catch (error) {
      toast.error(errText(error, "Couldn't update your avatar"));
    } finally {
      setAvatarBusy(null);
    }
  };

  return (
    <SettingsPage
      title="Profile"
      form
      className="sa"
      acts={
        <Btn v="pri" icon="check" loading={saving} disabled={!dirty || invalid} onClick={save}>
          Save
        </Btn>
      }
    >
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="row sa-pic">
          {user ? <Avatar name={user.name || user.email} image={user.image} size={44} /> : <Sk w={44} h={44} r={22} />}
          <div className="t">
            <b>Avatar</b>
            <span className="f">PNG, JPEG or WebP. Cropped to a square.</span>
          </div>
          <PickImage
            disabled={!user || !!avatarBusy}
            loading={avatarBusy === "up"}
            onFile={(file) => avatar(() => onAvatar(file), "up", "Avatar updated")}
          >
            Upload
          </PickImage>
          {user?.image && (
            <Btn
              disabled={!!avatarBusy}
              loading={avatarBusy === "rm"}
              onClick={() => avatar(onRemoveAvatar, "rm", "Avatar removed")}
            >
              Remove
            </Btn>
          )}
        </div>
        <div className="row sa-block">
          {user ? (
            <TextField
              label="Name"
              value={name}
              maxLength={NAME_MAX}
              autoComplete="name"
              onChange={(e) => setDraft(e.target.value)}
              error={invalid ? "Your name can't be empty." : undefined}
            />
          ) : (
            <SkField label="Name" />
          )}
        </div>
        <div className="row sa-block">
          {user ? (
            <TextField
              label="Email"
              value={user.email}
              readOnly
              after={
                onChangeEmail && (
                  <button type="button" className="sa-link" onClick={onChangeEmail}>
                    Change
                  </button>
                )
              }
            />
          ) : (
            <SkField label="Email" />
          )}
        </div>
      </form>

      <Sec title="Sign-in" />
      <div className="tray nohead">
        <div className="tb">
          {signInError ? (
            <div className="empty">{signInError}</div>
          ) : signIn ? (
            signIn.map((r) => (
              <div key={r.key} className="tr sa-signin">
                <span className="sa-sl">
                  <I n={r.icon} s="s" />
                  <span className="trunc">{r.label}</span>
                </span>
                <span className="sa-sd">{r.detail}</span>
                <span className="sa-sa">{r.action}</span>
              </div>
            ))
          ) : (
            [0, 1].map((i) => (
              <div key={i} className="tr sa-signin" aria-hidden>
                <span className="sa-sl">
                  <Sk w={14} h={14} r={4} />
                  <Sk w={90} />
                </span>
                <span className="sa-sd">
                  <Sk w={110} />
                </span>
                <span className="sa-sa" />
              </div>
            ))
          )}
        </div>
      </div>

      <Sec title="Sessions" />
      <div className="card">
        <div className="row" style={{ borderTop: 0 }}>
          <div className="t">
            <b>Sign out of all other devices</b>
            <span className="f">This browser stays signed in.</span>
          </div>
          <Btn
            icon="logout"
            loading={signingOut}
            disabled={!user}
            onClick={async () => {
              setSigningOut(true);
              try {
                await onSignOutOthers();
                toast.success("Signed out of every other device");
              } catch (error) {
                toast.error(errText(error, "Couldn't sign out the other devices"));
              } finally {
                setSigningOut(false);
              }
            }}
          >
            Sign out
          </Btn>
        </div>
      </div>
      {children}
    </SettingsPage>
  );
}

/** A field's skeleton: its label, then the input's box. */
export function SkField({ label }: { label: string }) {
  return (
    <div aria-hidden>
      <span className="lbl">{label}</span>
      <div className="input">
        <Sk w="40%" />
      </div>
    </div>
  );
}
