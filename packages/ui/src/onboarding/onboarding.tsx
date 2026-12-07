"use client";

import { ImageIcon, Upload } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { toast } from "sonner";

import { ONBOARDED_COOKIE } from "../lib/cookies";
import { Button } from "../ui/button";

// The questionnaire itself is in @openinary/dashboard (v31/auth/onboarding).

/**
 * Marks this browser as having seen an onboarded account. The dashboard
 * layouts read the `onboarded` cookie on the server and skip the backdrop.
 */
export function rememberOnboarded() {
  document.cookie = `${ONBOARDED_COOKIE}=1; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Crops a picked image to a centred square and shrinks it to a data URL small
 * enough to live in the user's `image` column.
 */
// ponytail: avatars ride inline as ~5-10 KB data URLs. Move them to object
// storage if anything starts listing users with their pictures in bulk.
export async function toSquareDataUrl(
  file: File,
  size = 128,
): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  canvas
    .getContext("2d")
    ?.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.85);
}

/**
 * A small square preview with upload, replace and remove buttons. Picked
 * images are cropped and shrunk with toSquareDataUrl, so `value` is always a
 * 128px data URL (or null). `id` goes on the hidden file input, for a label.
 */
export function ImagePicker({
  id,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  id: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  /** Drawn in the preview when there is no image. Defaults to an image icon. */
  placeholder?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-2">
      <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-ds-hover inset-ring inset-ring-ds-border">
        {value ? (
          <img src={value} alt="" className="size-full object-cover" />
        ) : (
          (placeholder ?? <ImageIcon className="size-4 text-ds-faint" />)
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <Upload />
        {value ? "Replace" : "Upload image"}
      </Button>
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          Remove
        </Button>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        disabled={disabled}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          // Cleared so picking the same file again still fires a change.
          e.target.value = "";
          if (!file) return;
          try {
            onChange(await toSquareDataUrl(file));
          } catch {
            toast.error("That image could not be read. Try a PNG or JPEG.");
          }
        }}
      />
    </div>
  );
}
