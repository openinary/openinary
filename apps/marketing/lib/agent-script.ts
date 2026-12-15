/**
 * The guided agent session: every request a visitor can click, what Claude
 * Code would call for it, and what it does to the live dashboard beside it.
 * The URLs are the ones the dashboard's own playground writes for the same
 * settings (apps/cloud/web/src/demo runs them).
 */
export type DemoStep =
  | { do: "open"; href: string; press?: string[]; fill?: [label: string, value: string][] }
  | { do: "folder"; path: string }
  | { do: "move"; path: string; to: string }
  | { do: "rename"; path: string; to: string }
  | { do: "delete"; path: string }
  | { do: "read"; tool: string; path: string };

export type Call = { tool: string; args: string; out: string };
export type Request = {
  ask: string;
  /** What the terminal says while it works. */
  doing: string;
  calls: Call[];
  say: string;
  url?: string;
  /** The result, where no dashboard shows it: a sample photo and the box it is cropped to. */
  shot?: { src: string; box: string };
  /** Destructive: Claude Code asks first, and `calls` only run on a yes. */
  confirm?: string;
  steps: DemoStep[];
};

const CDN = "https://cdn.openinary.dev/b/media/t";
const file = (path: string, transform: string) => ({ url: `${CDN}/${transform}/${path}`, call: { tool: "get_file", args: `path: "${path}", transform: "${transform}"`, out: "Ready to use" } });
const thumb = file("handbag.webp", "w_200,h_200,f_webp,q_70");
const og = file("lobby.webp", "w_1200,h_630,f_jpg,q_85");
const avatar = file("sam.webp", "w_128,h_128,g_face,f_auto,q_80");
const teaser = file("launch.mp4", "w_1280,so_2,eo_6");

export const requests = {
  thumb: {
    ask: "Make a square thumbnail of the handbag",
    doing: "Cropping",
    calls: [thumb.call],
    say: "200 by 200, in WebP. The original stays as it is.",
    url: thumb.url,
    shot: { src: "handbag.webp", box: "size-24" },
    steps: [
      { do: "read", tool: "get_file", path: "handbag.webp" },
      { do: "open", href: "/get-started/images?asset=handbag.webp", press: ["Thumbnail"] },
    ],
  },
  og: {
    ask: "I need a share image for the lobby page",
    doing: "Resizing",
    calls: [og.call],
    say: "1200 by 630, the size social cards expect. Paste it in og:image.",
    url: og.url,
    shot: { src: "lobby.webp", box: "aspect-[1200/630] w-48" },
    steps: [
      { do: "read", tool: "get_file", path: "lobby.webp" },
      { do: "open", href: "/get-started/images?asset=lobby.webp", press: ["OG image"] },
    ],
  },
  avatar: {
    ask: "Give me an avatar of Sam",
    doing: "Finding the face",
    calls: [avatar.call],
    say: "Centred on the face, in the lightest format each browser opens.",
    url: avatar.url,
    shot: { src: "portrait-1.webp", box: "size-24 object-[50%_25%]" },
    steps: [
      { do: "read", tool: "get_file", path: "sam.webp" },
      { do: "open", href: "/get-started/images?asset=sam.webp", press: ["Avatar"] },
    ],
  },
  teaser: {
    ask: "Cut 4 seconds out of the launch film",
    doing: "Trimming",
    calls: [teaser.call],
    say: "From 2 to 6 seconds, in 720p. The first request encodes it, the next ones come from the cache.",
    url: teaser.url,
    steps: [
      { do: "read", tool: "get_file", path: "launch.mp4" },
      { do: "open", href: "/get-started/videos?asset=launch.mp4", fill: [["Trim start", "00:02"], ["Trim end", "00:06"]] },
    ],
  },
  sort: {
    ask: "Put the loose product photos in one folder",
    doing: "Sorting",
    calls: [
      { tool: "list_files", args: 'path: ""', out: "8 files, 2 folders" },
      { tool: "move", args: 'path: "handbag.webp", to: "products"', out: "Moved" },
      { tool: "move", args: 'path: "serum.webp", to: "products"', out: "Moved" },
      { tool: "move", args: 'path: "vases.webp", to: "products"', out: "Moved" },
    ],
    say: "Three photos moved to products. People and places stay where they were.",
    steps: [
      { do: "read", tool: "list_files", path: "" },
      { do: "move", path: "handbag.webp", to: "products/handbag.webp" },
      { do: "move", path: "serum.webp", to: "products/serum.webp" },
      { do: "move", path: "vases.webp", to: "products/vases.webp" },
      { do: "open", href: "/?folder=products" },
    ],
  },
  remove: {
    ask: "Delete the old teaser in campaigns",
    doing: "Deleting",
    confirm: "Delete campaigns/teaser.mp4? This can't be undone.",
    calls: [{ tool: "delete", args: 'path: "campaigns/teaser.mp4"', out: "Deleted" }],
    say: "Gone, with every version made from it.",
    steps: [
      { do: "delete", path: "campaigns/teaser.mp4" },
      { do: "open", href: "/?folder=campaigns" },
    ],
  },
  log: {
    ask: "What can you do in my workspace?",
    doing: "Reading",
    calls: [{ tool: "get_account", args: "", out: "bucket: media, 8 tools allowed" }],
    say: "Eight tools, each with its own switch. Every call I make is listed on this page.",
    steps: [
      { do: "read", tool: "get_account", path: "" },
      { do: "open", href: "/settings/mcp" },
    ],
  },
} satisfies Record<string, Request>;

export type RequestId = keyof typeof requests;
