import { productMenu as productData, resourcesMenu as resourcesData, solutionsMenu as solutionsData } from "@openinary/site";

import {
  SolarBag,
  SolarBolt,
  SolarBook,
  SolarCode,
  SolarDashboard,
  SolarHistory,
  SolarImages,
  SolarRocket,
  SolarShield,
  SolarStorage,
  SolarTeam,
  SolarUpload,
  SolarVideo,
  type SolarIcon,
} from "@/components/site/solar";

export { footerColumns, headerLinks, legalLinks } from "@openinary/site";

export type NavItem = {
  href: string;
  label: string;
  description: string;
  icon: SolarIcon;
};

/** The Solar icon each shared menu entry names. */
const icons: Record<string, SolarIcon> = {
  "gallery-wide": SolarImages,
  "videocamera-record": SolarVideo,
  "upload-minimalistic": SolarUpload,
  bolt: SolarBolt,
  "server-square": SolarStorage,
  "widget-2": SolarDashboard,
  "code-square": SolarCode,
  "rocket-2": SolarRocket,
  "users-group-rounded": SolarTeam,
  "bag-4": SolarBag,
  "book-2": SolarBook,
  history: SolarHistory,
  "shield-check": SolarShield,
};

/** A menu entry before its icon: what a server layout can hand to a client header. */
export type NavData = (typeof productData)[number];
export const withIcons = (items: NavData[]): NavItem[] => items.map((item) => ({ ...item, icon: icons[item.icon] }));

export const productMenu = withIcons(productData);
export const solutionsMenu = withIcons(solutionsData);
export const resourcesMenu = withIcons(resourcesData);
