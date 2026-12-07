// Source-only: each app compiles this through transpilePackages. Every module
// that needs it carries its own "use client".
export * from "./adapter";
export { useOnboarding } from "./components/get-started/use-onboarding";
export { providerById } from "./components/buckets/providers";
export {
  type BucketView,
  useBucketMutations,
  useBuckets,
} from "./components/buckets/use-buckets";
export { ShellInset } from "./components/shell";
export { AppSidebar } from "./components/sidebar/app-sidebar";
export type { NavItem } from "./components/sidebar/nav-main";
export { SidebarAccount, WorkspaceTile } from "./components/sidebar/sidebar-account";
export { PageHeader, Page, Sheet } from "./components/page";
export * from "./ui/solar-icons";
export { useDeliveryBase } from "./hooks/use-delivery-base";
export { useHydrated } from "./hooks/use-hydrated";
export { formatSeconds, splitDelivery } from "./lib/activity";
export { useDocumentTitle, useTabTitle } from "./hooks/use-document-title";

// v3.1 design: the prototype's markup and classes (v31.css), as components.
export * from "./v31/primitives";
export * from "./v31/overlays";
export * from "./v31/sheet";
export * from "./v31/shell";
export * from "./v31/viewport";
export * from "./v31/nav";
export * from "./v31/account";
export * from "./v31/assets";
export * from "./v31/home";
export * from "./v31/settings";
export * from "./v31/playgrounds";
export * from "./v31/auth";
