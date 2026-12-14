"use client";

import { I, SettingsPage } from "@openinary/dashboard";
import { Link } from "@/lib/nav";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/confirm-action";
import { adminFetch } from "@/utils/orpc";

/**
 * Legal takedown by reference. A complaint quotes the URL a viewer saw, so
 * that is what this takes: the server resolves the bucket's owner and strips
 * any transform segment, so the *original* goes, not just the derivative in
 * the URL (which would be regenerated on the next request).
 */
export default function TakedownPage() {
  const [ref, setRef] = useState("");
  // Set when the file lives in a customer's own bucket: not ours to delete.
  const [external, setExternal] = useState<{ userId: string; message: string } | null>(null);
  const trimmed = ref.trim();
  // Confirm on the filename rather than the whole URL: retyping a signed CDN
  // path is busywork, but naming the file is a deliberate act.
  const filename = trimmed.split(/[?#]/)[0].split("/").filter(Boolean).pop();

  return (
    <SettingsPage title="Takedown" form>
      <div className="card">
        <div className="hd" style={{ flexDirection: "column", alignItems: "stretch", gap: 4 }}>
          <b>Remove an asset</b>
          <span className="f" style={{ fontSize: 12 }}>
            Paste the URL or path from the complaint. The original and every cached variant are removed, and the
            freed storage is credited back to the account.
          </span>
        </div>
        <div className="row" style={{ flexDirection: "column", alignItems: "stretch" }}>
          <input
            className="input mono"
            value={ref}
            onChange={(event) => {
              setRef(event.target.value);
              setExternal(null);
            }}
            placeholder="https://cdn.openinary.dev/b/…/t/photo.png"
            aria-label="Asset URL or path"
            style={{ height: 30 }}
          />
          {external && (
            <div role="alert" className="callout">
              <I n="alert" s="s" />
              <div style={{ fontSize: 12.5 }}>
                <b>Not in Openinary storage</b>
                <div className="q" style={{ marginTop: 2 }}>
                  {external.message}
                </div>
                <Link href={`/users/${external.userId}`} className="ws-link" style={{ marginTop: 6, display: "inline-block" }}>
                  Open the account to suspend it
                </Link>
              </div>
            </div>
          )}
          {trimmed && filename && !external && (
            <div>
              <ConfirmAction
                label="Delete asset"
                trigger="danger"
                icon="trash"
                destructive
                confirmWith={filename}
                title="Remove this asset?"
                description={`Deletes ${filename} from the bucket in that URL. There is no undo.`}
                consequences={[
                  "The original file, so nothing can regenerate a derivative from it.",
                  "Every cached transform of it, whatever size or format was requested.",
                  "The freed storage is credited back to the account that owns the bucket.",
                  "The owner is resolved from the bucket id in the URL, not from anything typed here.",
                ]}
                confirmLabel="Delete asset"
                onConfirm={async () => {
                  try {
                    await adminFetch("/admin/asset", { method: "DELETE", body: JSON.stringify({ ref: trimmed }) });
                  } catch (error) {
                    const body = (error as { body?: { code?: string; userId?: string } }).body;
                    if (body?.code === "EXTERNAL_BUCKET" && body.userId) {
                      setExternal({ userId: body.userId, message: (error as Error).message });
                      return;
                    }
                    throw error;
                  }
                  toast.success("Asset removed");
                  setRef("");
                }}
              />
            </div>
          )}
        </div>
      </div>
    </SettingsPage>
  );
}
