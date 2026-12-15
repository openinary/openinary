/** What the photo drop asks of a photo (lib/render-photo.ts draws it). */
export type Spec = { w: number | null; h: number | null; fmt: "auto" | "webp" | "jpg"; q: number | null; round: boolean; gray: boolean; blur: boolean };
export const plain: Spec = { w: 800, h: null, fmt: "auto", q: null, round: false, gray: false, blur: false };
export const size = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);
