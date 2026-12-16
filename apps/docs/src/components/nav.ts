/**
 * The marketing site's menus (@openinary/site), with the same Solar icons by
 * Iconify name. Links go through `href()` (./site.ts), so they work in
 * production and in dev.
 */
import * as shared from "@openinary/site";
import { docs, href } from "./site";

export type NavItem = { href: string; label: string; description: string; icon: string };

const local = (items: shared.NavItem[]): NavItem[] =>
  items.map((item) => ({ ...item, href: href(item.href), icon: `solar:${item.icon}-bold-duotone` }));

export const productMenu = local(shared.productMenu);
export const solutionsMenu = local(shared.solutionsMenu);
export const resourcesMenu = local(shared.resourcesMenu);
export const headerLinks = shared.headerLinks.map((link) => ({ ...link, href: href(link.href) }));
export const legalLinks = shared.legalLinks.map((link) => ({ ...link, href: href(link.href) }));

/** The docs' two parts, at the top of the sidebar: in Lucide, as the rows under them and the dashboard. */
export const docsMenu: NavItem[] = resourcesMenu
  .filter((item) => item.href.startsWith(docs("/")))
  .map((item) => ({ ...item, icon: item.href === docs("/api-reference") ? "lucide:code" : "lucide:book-open" }));
