"use client";

import {
  ApiAccessCard,
  ApiKeyField,
  type ApiKeyItem,
  ApiKeyScope,
  ApiKeysCard,
  CreateApiKeyDialog,
  useOpeninary,
  Input,
} from "@openinary/ui";
import { useBuckets } from "@openinary/dashboard";
import { DOCS_SITE_URL } from "@openinary/site";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useActiveBucket } from "@/components/active-bucket";
import { rememberHasApiKey } from "@/components/dashboard-providers";
import { authClient } from "@/lib/auth-client";
import logger from "@/lib/logger";
import { API_BASE_URL } from "@/lib/api-base-url";

const DEFAULT_EXPIRES = "365";
const DAY_SECONDS = 24 * 60 * 60;

interface ApiKey {
  id: string;
  name: string | null;
  start: string | null;
  enabled: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  lastRequest: Date | null;
  permissions: Record<string, string[]> | null;
  metadata?: unknown;
}

/** "default" or a connected bucket's id: one key, one bucket. */
type KeyBucket = string;

const DEFAULT_BUCKET = "default";

/** A key's bucket; keys made before buckets could be chosen are the default's. */
function bucketOfKey(metadata: unknown): KeyBucket {
  let value = metadata;
  for (let i = 0; i < 2 && typeof value === "string"; i++) {
    try {
      value = JSON.parse(value);
    } catch {
      return DEFAULT_BUCKET;
    }
  }
  const bucketId = (value as { bucketId?: unknown } | null)?.bucketId;
  return typeof bucketId === "string" && bucketId ? bucketId : DEFAULT_BUCKET;
}

export function ApiKeyManager() {
  const queryClient = useQueryClient();
  const [keys, setKeys] = useState<ApiKey[]>();
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [expires, setExpires] = useState(DEFAULT_EXPIRES);
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  // The last key made on this page, filled into the example until reload.
  const [lastKey, setLastKey] = useState<string | null>(null);
  // Absolute, from the page's origin: known only in the browser.
  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  const { apiBaseUrl, fetch } = useOpeninary();
  const buckets = useBuckets().data;
  // A new key is limited to the bucket being browsed unless picked otherwise.
  const { bucketId: browsing } = useActiveBucket();
  const [bucket, setBucket] = useState<KeyBucket>(browsing ?? DEFAULT_BUCKET);
  const connected = buckets?.filter((b) => b.source === "dashboard") ?? [];
  const defaultName = buckets?.find((b) => b.isDefault)?.name ?? "This server's disk";
  const bucketLabel = (id: KeyBucket) =>
    id === DEFAULT_BUCKET
      ? `Default bucket (${defaultName})`
      : (connected.find((b) => b.id === id)?.name ?? "Disconnected bucket");

  const loadKeys = async () => {
    try {
      const result = await authClient.apiKey.list();
      if (result.error) throw new Error(result.error.message);
      setKeys(result.data.apiKeys);
      rememberHasApiKey(queryClient, result.data.apiKeys.length);
    } catch (err) {
      logger.error("Error loading API keys", { error: err });
      setError("Failed to load API keys.");
    }
  };

  useEffect(() => {
    loadKeys();
    // The root API: a key reaches its own bucket from there, whichever is browsed.
    setBaseUrl(new URL(API_BASE_URL, window.location.origin).href.replace(/\/+$/, ""));
  }, []);

  const handleOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setCreatedKey(null);
      setName("");
      setExpires(DEFAULT_EXPIRES);
      setBucket(browsing ?? DEFAULT_BUCKET);
    }
  };

  const handleCreate = async () => {
    const days = Number.parseInt(expires, 10);
    if (!name.trim() || !Number.isInteger(days) || days < 1 || days > 3650) {
      toast.error("Enter a name and an expiry between 1 and 3650 days.");
      return;
    }
    setCreating(true);
    try {
      // Through the API, which checks the bucket exists before limiting the key to it.
      const res = await fetch(`${apiBaseUrl}/api-keys/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          expiresIn: days * DAY_SECONDS,
          bucketId: bucket,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.apiKey?.key) {
        throw new Error(body?.message || "Failed to create API key");
      }
      setCreatedKey(body.apiKey.key);
      setLastKey(body.apiKey.key);
      await loadKeys();
    } catch (err) {
      logger.error("Error creating API key", { error: err });
      toast.error(
        err instanceof Error ? err.message : "Failed to create API key",
      );
    } finally {
      setCreating(false);
    }
  };

  const revokeKey = async (key: ApiKeyItem) => {
    const result = await authClient.apiKey.delete({ keyId: key.id });
    if (!result.data) {
      toast.error(result.error?.message || "Failed to revoke API key");
      return;
    }
    toast.success(`Revoked "${key.name ?? "API key"}"`);
    await loadKeys();
  };

  return (
    <div className="flex flex-col gap-4">
      <ApiAccessCard
        baseUrl={baseUrl}
        description="Upload, list and manage your files from your own scripts and CI."
        example={`curl ${baseUrl ?? "https://media.example.com/api"}/storage \\\n  -H "Authorization: Bearer ${lastKey ?? "YOUR_API_KEY"}"`}
        note="Each key may make 100 requests a minute."
        links={[
          { label: "Guide", href: `${DOCS_SITE_URL}/configuration/authentication` },
          { label: "Reference", href: `${DOCS_SITE_URL}/api-reference` },
        ]}
      />
      <ApiKeysCard
        keys={keys?.map((key) => ({
          ...key,
          scopes: [
            <ApiKeyScope key="bucket">{bucketLabel(bucketOfKey(key.metadata))}</ApiKeyScope>,
            ...Object.entries(key.permissions ?? {}).flatMap(([resource, actions]) =>
              actions.map((action) => (
                <ApiKeyScope key={`${resource}:${action}`}>
                  {resource}:{action}
                </ApiKeyScope>
              )),
            ),
          ],
        }))}
        isLoading={!keys && !error}
        error={error}
        description="Each key works with one bucket. Keep them secret, like a password."
        onCreate={() => setDialogOpen(true)}
        onRevoke={revokeKey}
      />

      <CreateApiKeyDialog
        open={dialogOpen}
        onOpenChange={handleOpenChange}
        createdKey={createdKey}
        pending={creating}
        onSubmit={handleCreate}
        canSubmit={!!name.trim()}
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
        {connected.length > 0 && (
          <ApiKeyField
            label="Bucket"
            hint="A key works with one bucket: its uploads go there, whichever bucket is the default. Create one key per bucket."
          >
            <select
              value={bucket}
              onChange={(e) => setBucket(e.target.value)}
              className="h-8 w-full cursor-pointer rounded-[8px] border border-ds-border-strong bg-ds-field px-2 text-[13px] text-ds-text outline-none focus-visible:border-ds-ring focus-visible:ring-[3px] focus-visible:ring-ds-ring/20"
            >
              <option value={DEFAULT_BUCKET}>{bucketLabel(DEFAULT_BUCKET)}</option>
              {connected.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </ApiKeyField>
        )}
        <ApiKeyField label="Expires in (days)" htmlFor="api-key-expires" hint="Up to 3650.">
          <Input
            id="api-key-expires"
            type="number"
            min={1}
            max={3650}
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        </ApiKeyField>
      </CreateApiKeyDialog>
    </div>
  );
}
