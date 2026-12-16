/** Every page of the developer version, under one prefix. */
export const HOME3 = "/home-3";
export const links3 = {
  // The address the homepage test serves it at, see lib/homepage-test.ts.
  home: "/",
  playground: `${HOME3}/playground`,
  agents: `${HOME3}/agents`,
  pricing: `${HOME3}/pricing`,
  compare: (slug: string) => `${HOME3}/compare/${slug}`,
};
export const menu3 = [
  { href: links3.playground, label: "Playground", description: "Edit a URL, see what it makes.", icon: "code-square" },
  { href: links3.agents, label: "Agents", description: "Give yours a media library.", icon: "rocket-2" },
  { href: links3.pricing, label: "Pricing" },
  { href: "/#compare", label: "Compare", description: "Next to the other media platforms.", icon: "bolt" },
  { href: "/docs", label: "Docs" },
];
/** The four with a price we can compute, and the one line each card carries. */
export const rivals = [
  { slug: "cloudinary", name: "Cloudinary", line: "Nearly the same URLs. A price on each line, no credits to convert." },
  { slug: "imagekit", name: "ImageKit", line: "Delivery for a fraction of the price, and an engine you can host." },
  { slug: "imgix", name: "imgix", line: "Images, video and uploads together, with a free plan to start." },
  { slug: "uploadcare", name: "Uploadcare", line: "Your own bucket, video from the URL, and a React uploader too." },
];
