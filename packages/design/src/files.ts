export type FileRefusal = "type" | "size" | "count";

export interface RefusedFile {
  file: File;
  /** Why: not an accepted type, too big, or more than one file. */
  reason: FileRefusal;
  /** A sentence to show: "notes.pdf is not an accepted type." */
  message: string;
}

/** `412 KB`, `38.2 MB`: 1024 bytes in a KB, as the dashboard counts. */
export function formatBytes(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let i = 0;
  while (value >= 1023.5 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${i < 2 ? Math.round(value) : Number(value.toFixed(1))} ${units[i]}`;
}

/** The rule of the `accept` attribute, which a drop does not go through. */
export function isAccepted({ name, type }: { name: string; type: string }, accept?: string) {
  const rules = (accept ?? "").toLowerCase().split(",").map((rule) => rule.trim()).filter(Boolean);
  if (!rules.length) return true;
  const [file, mime] = [name.toLowerCase(), type.toLowerCase()];
  return rules.some((rule) => (rule.startsWith(".") ? file.endsWith(rule) : rule.endsWith("/*") ? mime.startsWith(rule.slice(0, -1)) : mime === rule));
}

/** Sorts what was dropped, picked or pasted into what can be sent and what cannot. */
export function sortFiles(files: File[], { accept, maxSize = Infinity, multiple }: { accept?: string; maxSize?: number; multiple?: boolean }) {
  const taken: File[] = [];
  const refused: RefusedFile[] = [];
  for (const file of files) {
    if (!isAccepted(file, accept)) refused.push({ file, reason: "type", message: `${file.name} is not an accepted type.` });
    else if (file.size > maxSize) refused.push({ file, reason: "size", message: `${file.name} is ${formatBytes(file.size)}. The limit is ${formatBytes(maxSize)}.` });
    else if (!multiple && taken.length) refused.push({ file, reason: "count", message: `${file.name} was left out: only one file can be added.` });
    else taken.push(file);
  }
  return { taken, refused };
}
