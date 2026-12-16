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
export const menu = [
  { href: links.images, label: "Images" },
  { href: links.cloudinary, label: "vs Cloudinary" },
  { href: links.tools, label: "Free tools" },
  { href: links.pricing, label: "Pricing" },
];
