"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "openinary:bucket";

type ActiveBucket = {
  /** The bucket the dashboard browses, null for the default one (the root routes). */
  bucketId: string | null;
  setBucketId: (id: string | null) => void;
};

const ActiveBucketContext = createContext<ActiveBucket>({
  bucketId: null,
  setBucketId: () => {},
});

/**
 * Which bucket this browser is looking at, kept per browser like the theme.
 * Read after mount, so the server render and the first client render agree
 * (default bucket), then the saved one takes over.
 */
export function ActiveBucketProvider({ children }: { children: React.ReactNode }) {
  const [bucketId, setState] = useState<string | null>(null);

  useEffect(() => {
    setState(window.localStorage.getItem(STORAGE_KEY));
  }, []);

  const setBucketId = useCallback((id: string | null) => {
    if (id) window.localStorage.setItem(STORAGE_KEY, id);
    else window.localStorage.removeItem(STORAGE_KEY);
    setState(id);
  }, []);

  return (
    <ActiveBucketContext.Provider value={{ bucketId, setBucketId }}>
      {children}
    </ActiveBucketContext.Provider>
  );
}

export const useActiveBucket = () => useContext(ActiveBucketContext);

/** A base URL moved to one bucket's routes: "/api" becomes "/api/b/{id}". */
export const inBucket = (base: string, bucketId: string | null) =>
  bucketId ? `${base.replace(/\/+$/, "")}/b/${bucketId}` : base;
