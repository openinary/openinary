/** Every page of the marketing version, under one prefix. */
export const HOME2 = "/home-2";
export const links = {
  // The address the homepage test serves it at, see lib/homepage-test.ts.
  home: "/",
  images: `${HOME2}/images`,
  pricing: `${HOME2}/pricing`,
  cloudinary: `${HOME2}/cloudinary`,
  tools: `${HOME2}/tools`,
  converter: `${HOME2}/tools/url-converter`,
};
/** In the header of every version, after its own menu, and in the footer. */
export const sponsors = { href: "/sponsors", label: "Sponsors" };
/** The class of the header's and footer's links. */
export const quiet = "text-ink-11 transition-colors duration-150 hover:text-ink-12";

/** Entries with an icon are the rows of the mobile menu, which has its own Pricing and Docs. */
export const menu = [
  { href: links.images, label: "Images", description: "Resize, crop and convert from the URL.", icon: "gallery-wide" },
  { href: links.cloudinary, label: "vs Cloudinary", description: "Compare the bill, line by line.", icon: "bolt" },
  { href: links.tools, label: "Free tools", description: "Convert your URLs, no account needed.", icon: "widget-2" },
  { href: links.pricing, label: "Pricing" },
  { href: "/docs", label: "Docs" },
];
