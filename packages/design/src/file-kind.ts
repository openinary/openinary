export type FileKind = "image" | "video" | "audio" | "code" | "file";

const KINDS: [FileKind, RegExp][] = [
  ["image", /\.(jpe?g|png|webp|avif|gif|svg|heic|heif|tiff?|bmp|ico|psd|raw)$/i],
  ["video", /\.(mp4|webm|mov|m4v|mkv|avi|m3u8)$/i],
  ["audio", /\.(mp3|wav|ogg|m4a|flac|aac)$/i],
  ["code", /\.(jsx?|tsx?|mjs|cjs|json|css|html?|mdx?|ya?ml|toml|sh|env|astro|vue|svelte)$/i],
];

/** What a file is, by the end of its name. */
export const fileKind = (name: string): FileKind => KINDS.find(([, test]) => test.test(name))?.[0] ?? "file";
