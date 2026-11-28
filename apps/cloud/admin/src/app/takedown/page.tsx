"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/confirm-action";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { adminFetch } from "@/utils/orpc";

/**
 * Legal takedown by reference. A complaint quotes the URL a viewer saw, so
 * that is what this takes - the server resolves the bucket's owner and strips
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
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Remove an asset</CardTitle>
        <CardDescription>
          Paste the URL or path from the complaint. The original and every
          cached variant are removed, and the freed storage is credited back to
          the account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Input
          value={ref}
          onChange={(event) => {
            setRef(event.target.value);
            setExternal(null);
          }}
          placeholder="https://cdn.openinary.dev/b/…/t/photo.png"
          className="font-mono"
        />
        {external ? (
          <div
            role="alert"
            className="mt-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
          >
            <p className="font-medium text-destructive">Not in Openinary storage</p>
            <p className="mt-1 text-muted-foreground">{external.message}</p>
            <Link
              href={`/users/${external.userId}`}
              className="mt-2 inline-block font-medium underline underline-offset-2"
            >
              Open the account to suspend it
            </Link>
          </div>
        ) : null}
      </CardContent>
      {trimmed && filename && !external ? (
        <CardFooter>
          <ConfirmAction
            label="Delete asset"
            triggerVariant="destructive"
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
                await adminFetch("/admin/asset", {
                  method: "DELETE",
                  body: JSON.stringify({ ref: trimmed }),
                });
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
        </CardFooter>
      ) : null}
    </Card>
  );
}
