"use client";

import {
  type ApiKeyItem,
  ApiKeyScope,
  ApiKeysCard,
  CreateApiKeyDialog,
  SettingsField,
  useOpeninary,
} from "@openinary/ui";
import { useBuckets } from "@openinary/dashboard";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useActiveBucket } from "@/components/active-bucket";
import { authClient } from "@/lib/auth-client";
import logger from "@/lib/logger";
import { Input } from "@openinary/dashboard/ui/input";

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

/** "default", a connected bucket's id, or "" for a key that reaches every bucket. */
type KeyBucket = string;

const DEFAULT_BUCKET = "default";

/** The bucket a key's metadata limits it to, "" when it reaches every bucket. */
function bucketOfKey(metadata: unknown): KeyBucket {
  let value = metadata;
  for (let i = 0; i < 2 && typeof value === "string"; i++) {
    try {
      value = JSON.parse(value);
    } catch {
      return "";
    }
  }
  const bucketId = (value as { bucketId?: unknown } | null)?.bucketId;
  return typeof bucketId === "string" ? bucketId : "";
}

export function ApiKeyManager() {
  const [keys, setKeys] = useState<ApiKey[]>();
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [expires, setExpires] = useState(DEFAULT_EXPIRES);
  const [creating, setCreating] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const { apiBaseUrl, fetch } = useOpeninary();
  const buckets = useBuckets().data;
  // A new key is limited to the bucket being browsed unless picked otherwise.
  const { bucketId: browsing } = useActiveBucket();
  const [bucket, setBucket] = useState<KeyBucket>(browsing ?? DEFAULT_BUCKET);
  const connected = buckets?.filter((b) => b.source === "dashboard") ?? [];
  const defaultName = buckets?.find((b) => b.isDefault)?.name ?? "This server's disk";
  const bucketLabel = (id: KeyBucket) =>
    id === ""
      ? "All buckets"
      : id === DEFAULT_BUCKET
        ? `Default bucket (${defaultName})`
        : (connected.find((b) => b.id === id)?.name ?? "Disconnected bucket");

  const loadKeys = async () => {
    try {
      const result = await authClient.apiKey.list();
      if (result.error) throw new Error(result.error.message);
      setKeys(result.data.apiKeys);
    } catch (err) {
      logger.error("Error loading API keys", { error: err });
      setError("Failed to load API keys.");
    }
  };

  useEffect(() => {
    loadKeys();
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
          bucketId: bucket || null,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.apiKey?.key) {
        throw new Error(body?.message || "Failed to create API key");
      }
      setCreatedKey(body.apiKey.key);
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

  const toggleKey = async (key: ApiKeyItem) => {
    const result = await authClient.apiKey.update({
      keyId: key.id,
      enabled: !key.enabled,
    });
    if (!result.data) {
      toast.error(result.error?.message || "Failed to update API key");
      return;
    }
    await loadKeys();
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
    <>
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
        onCreate={() => setDialogOpen(true)}
        onToggle={toggleKey}
        onRevoke={revokeKey}
      />

      <CreateApiKeyDialog
        open={dialogOpen}
        onOpenChange={handleOpenChange}
        createdKey={createdKey}
        pending={creating}
        onSubmit={handleCreate}
        description={
          <>
            Send it as the <code className="font-mono">x-api-key</code> header,
            or as <code className="font-mono">Authorization: Bearer</code>.
            Name it after the app that will use it.
          </>
        }
      >
        <SettingsField label="Key name">
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Production server"
            maxLength={32}
          />
        </SettingsField>
        {connected.length > 0 && (
          <SettingsField
            label="Bucket"
            hint="The key can only reach this bucket: its uploads go there whichever bucket is the default."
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
              <option value="">All buckets</option>
            </select>
          </SettingsField>
        )}
        <SettingsField label="Expires in (days)" hint="Up to 3650.">
          <Input
            type="number"
            min={1}
            max={3650}
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        </SettingsField>
      </CreateApiKeyDialog>
    </>
  );
}
