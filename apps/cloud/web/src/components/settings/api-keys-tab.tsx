"use client";

import {
  ApiAccessCard,
  ApiKeyField,
  ApiKeyScope,
  ApiKeysCard,
  CreateApiKeyDialog,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openinary/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Input } from "@openinary/dashboard/ui/input";
import { orpc } from "@/utils/orpc";

const DEFAULT_EXPIRES = "365";
const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? null;

export function ApiKeysTab() {
  const queryClient = useQueryClient();
  const keys = useQuery(orpc.apiKey.list.queryOptions());
  const buckets = useQuery(orpc.bucket.list.queryOptions());

  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [scope, setScope] = useState("");
  const [expires, setExpires] = useState(DEFAULT_EXPIRES);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  // The last key made on this page, filled into the example until reload.
  const [lastKey, setLastKey] = useState<string | null>(null);
  const selectHost = useRef<HTMLDivElement>(null);
  const [selectOpen, setSelectOpen] = useState(false);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.apiKey.list.key() });

  const create = useMutation(
    orpc.apiKey.create.mutationOptions({ onSuccess: refresh }),
  );
  const remove = useMutation(
    orpc.apiKey.delete.mutationOptions({ onSuccess: refresh }),
  );

  const bucketName = (id: string) =>
    buckets.data?.find((b) => b.id === id)?.name ?? "Unknown bucket";

  // Derived rather than synced through an effect: the list arrives after the
  // first render, and the first bucket is the only sensible default now that
  // "no bucket" isn't an option.
  const selectedScope = scope || buckets.data?.[0]?.id || "";

  const handleOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setCreatedKey(null);
      setName("");
      setExpires(DEFAULT_EXPIRES);
    }
  };

  const handleCreate = async () => {
    const days = Number.parseInt(expires, 10);
    if (!name.trim() || !Number.isInteger(days) || days < 1 || days > 365) {
      toast.error("Enter a name and an expiry between 1 and 365 days.");
      return;
    }
    if (!selectedScope) {
      toast.error("Select a bucket for this key.");
      return;
    }
    try {
      const { key } = await create.mutateAsync({
        name: name.trim(),
        bucketId: selectedScope,
        expiresInDays: days,
      });
      setCreatedKey(key);
      setLastKey(key);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create API key",
      );
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <ApiAccessCard
        baseUrl={SERVER_URL}
        description="Upload, list and manage your files from your own scripts and CI."
        example={`curl ${SERVER_URL ?? "https://cdn.openinary.dev"}/storage \\\n  -H "Authorization: Bearer ${lastKey ?? "YOUR_API_KEY"}"`}
        links={[
          { label: "Guide", href: "https://openinary.dev/docs/cloud/api" },
          { label: "Reference", href: "https://openinary.dev/docs/api-reference" },
        ]}
      />
      <ApiKeysCard
        keys={keys.data?.map((key) => ({
          ...key,
          scopes: [
            key.bucketId ? (
              <ApiKeyScope key="bucket">{bucketName(key.bucketId)}</ApiKeyScope>
            ) : (
              // Pre-dates one-bucket-per-key. Still works, but follows the
              // active bucket, so it's worth replacing.
              <ApiKeyScope
                key="bucket"
                title="Legacy key: writes to whichever bucket is active. Replace it with a bucket-scoped one."
                className="bg-ds-amber/10 text-ds-amber"
              >
                any bucket
              </ApiKeyScope>
            ),
          ],
        }))}
        isLoading={keys.isLoading}
        error={keys.isError ? "Failed to load API keys." : null}
        description="Each key works with one bucket. Keep them secret, like a password."
        onCreate={() => setDialogOpen(true)}
        onRevoke={async (key) => {
          await remove.mutateAsync({ keyId: key.id });
          toast.success(`Revoked "${key.name ?? "API key"}"`);
        }}
      />

      <CreateApiKeyDialog
        open={dialogOpen}
        onOpenChange={handleOpenChange}
        createdKey={createdKey}
        pending={create.isPending}
        canSubmit={!!name.trim() && !!selectedScope}
        onSubmit={handleCreate}
        onEscapeKeyDown={(event) => selectOpen && event.preventDefault()}
        description={
          <>
            Send it as the <code className="font-mono">x-api-key</code> header,
            or as <code className="font-mono">Authorization: Bearer</code>.
          </>
        }
      >
        <ApiKeyField label="Name" htmlFor="api-key-name" hint="After the app that will use it.">
          <Input
            id="api-key-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Production server"
            maxLength={32}
          />
        </ApiKeyField>
        {/* The popup is portalled in here: outside the dialog, its focus
            trap closes the popup as it opens (the flash). */}
        <div ref={selectHost}>
        <ApiKeyField label="Bucket" hint="Can't be changed later.">
          <Select
            onOpenChange={setSelectOpen}
            disabled={!buckets.data?.length}
            items={buckets.data?.map((bucket) => ({
              value: bucket.id,
              label: bucket.name,
            }))}
            onValueChange={(value) => value !== null && setScope(value)}
            value={selectedScope || null}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent container={selectHost} alignItemWithTrigger={false}>
              {buckets.data?.map((bucket) => (
                <SelectItem key={bucket.id} value={bucket.id}>
                  {bucket.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ApiKeyField>
        </div>
        <ApiKeyField label="Expires in (days)" htmlFor="api-key-expires" hint="Up to 365.">
          <Input
            id="api-key-expires"
            type="number"
            min={1}
            max={365}
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        </ApiKeyField>
      </CreateApiKeyDialog>
    </div>
  );
}
