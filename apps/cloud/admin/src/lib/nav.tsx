import {
  Link as RouterLink,
  notFound as routerNotFound,
  useLocation,
  useRouter as useTanstackRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useMemo } from "react";

/**
 * next/link and next/navigation's API over TanStack Router (as
 * apps/cloud/web/src/lib/nav.tsx), so the pages and the @openinary/dashboard
 * adapter stay as they were written.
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
    }),
    [router],
  );
}

export const usePathname = () => useLocation({ select: (l) => l.pathname });

/** The current route's params, from wherever in the tree (the shell reads them too). */
export function useParams<T extends Record<string, string | undefined>>() {
  const params = useRouterState({ select: (s) => s.matches[s.matches.length - 1]?.params });
  return (params ?? {}) as T;
}

export function useSearchParams() {
  const search = useLocation({ select: (l) => l.searchStr });
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function notFound(): never {
  throw routerNotFound();
}
