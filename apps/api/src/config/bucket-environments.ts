import { randomUUID } from "node:crypto";
import { getDatabase, kvGet, kvSet } from "shared";

// Environments ("Production", "Staging"): labels the dashboard files buckets
// under, each with one of the Cloud's colours. Nothing is served differently.
// Kept as one JSON value in app_state, like Cloud's bucket_environment table
// but without a migration on either dialect: a handful of labels and one id
// per bucket, the root bucket ("disk" or "env") included.

export const ENVIRONMENT_COLORS = ["blue", "green", "amber", "red", "violet", "pink", "cyan", "grey"] as const;
export type EnvironmentColor = (typeof ENVIRONMENT_COLORS)[number];
export type Environment = { id: string; name: string; color: EnvironmentColor };

type State = { environments: Environment[]; assigned: Record<string, string> };

const KEY = "bucket_environments";
const MAX = 50;

async function read(): Promise<State> {
  const raw = await kvGet(await getDatabase(), KEY);
  try {
    const state = raw ? (JSON.parse(raw) as State) : null;
    if (state && Array.isArray(state.environments) && state.assigned) return state;
  } catch {}
  return { environments: [], assigned: {} };
}

// ponytail: read-modify-write without a lock; two admins editing labels in
// the same millisecond can lose one edit. A table if that ever matters.
async function write(change: (state: State) => void): Promise<State> {
  const state = await read();
  change(state);
  await kvSet(await getDatabase(), KEY, JSON.stringify(state));
  return state;
}

export const listEnvironments = async () => (await read()).environments;
export const environmentAssignments = async () => (await read()).assigned;

export async function createEnvironment(name: string, color: EnvironmentColor): Promise<Environment | null> {
  const env: Environment = { id: randomUUID(), name, color };
  let added = false;
  await write((s) => {
    if (s.environments.length >= MAX) return;
    s.environments.push(env);
    added = true;
  });
  return added ? env : null;
}

export async function updateEnvironment(
  id: string,
  change: { name?: string; color?: EnvironmentColor },
): Promise<boolean> {
  let found = false;
  await write((s) => {
    const env = s.environments.find((e) => e.id === id);
    if (!env) return;
    found = true;
    if (change.name) env.name = change.name;
    if (change.color) env.color = change.color;
  });
  return found;
}

/** Its buckets are left without an environment. */
export async function deleteEnvironment(id: string): Promise<boolean> {
  let found = false;
  await write((s) => {
    found = s.environments.some((e) => e.id === id);
    s.environments = s.environments.filter((e) => e.id !== id);
    for (const [bucket, env] of Object.entries(s.assigned)) if (env === id) delete s.assigned[bucket];
  });
  return found;
}

/** Files `bucketId` under `environmentId`, or under none (null). False for an unknown environment. */
export async function setBucketEnvironment(bucketId: string, environmentId: string | null): Promise<boolean> {
  let ok = true;
  await write((s) => {
    if (environmentId === null) {
      delete s.assigned[bucketId];
      return;
    }
    if (!s.environments.some((e) => e.id === environmentId)) {
      ok = false;
      return;
    }
    s.assigned[bucketId] = environmentId;
  });
  return ok;
}

/** Forgets a disconnected bucket's label. */
export const forgetBucketEnvironment = (bucketId: string) =>
  write((s) => {
    delete s.assigned[bucketId];
  });
