import {
  Link as RouterLink,
  notFound as routerNotFound,
  useLocation,
  useParams as useTanstackParams,
  useRouter as useTanstackRouter,
} from "@tanstack/react-router";
import { useMemo } from "react";

/**
 * next/link and next/navigation's API over TanStack Router, so components
 * and the @openinary/dashboard adapter stay as they were written.
 */
export function Link({ href, ...props }: React.ComponentProps<"a"> & { href: string }) {
  return <RouterLink to={href} {...props} />;
}

/** Stable across renders, as Next's is: effects list it in their dependencies. */
export function useRouter() {
  const router = useTanstackRouter();
  return useMemo(
    () => ({
      push: (href: string) => void router.navigate({ href }),
      replace: (href: string) => void router.navigate({ href, replace: true }),
      back: () => router.history.back(),
      forward: () => router.history.forward(),
      refresh: () => void router.invalidate(),
    }),
    [router],
  );
}

export const usePathname = () => useLocation({ select: (l) => l.pathname });

export function notFound(): never {
  throw routerNotFound();
}

export function useParams<T extends Record<string, string>>(): T {
  const params: Record<string, string> = useTanstackParams({ strict: false });
  return params as T;
}
