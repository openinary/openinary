/** "Marketing assets" is MA, "acme" is A, an email its first letter. Empty when nothing can be read. */
export function initials(name: string) {
  const words: string[] = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const picked = words.length > 1 && !name.includes("@") ? [words[0], words[words.length - 1]] : words.slice(0, 1);
  // Array.from keeps a letter outside the BMP whole.
  return picked.map((w) => Array.from(w)[0]).join("").toUpperCase();
}
