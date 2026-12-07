"use client";

/**
 * Form parts of the settings pages, in the prototype's markup: a field is a
 * .lbl over an .input (a real <input> inside), a switch is a .toggle.
 */
import { useId, useRef } from "react";

import { Btn, type BtnProps, cx } from "../../primitives";

export function Field({
  label,
  help,
  error,
  children,
  htmlFor,
}: {
  label: React.ReactNode;
  help?: React.ReactNode;
  error?: React.ReactNode;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="lbl" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <div className="help sa-err" role="alert">
          {error}
        </div>
      ) : (
        help && <div className="help">{help}</div>
      )}
    </div>
  );
}

/** A labelled text input. `after` sits inside the field on the right (a link, a hint). */
export function TextField({
  label,
  help,
  error,
  after,
  mono,
  className,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: React.ReactNode;
  help?: React.ReactNode;
  error?: React.ReactNode;
  after?: React.ReactNode;
  mono?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} help={help} error={error} htmlFor={id}>
      <div className={cx("input", "sa-input", !!error && "bad", input.readOnly && "sa-ro", className)}>
        <input id={id} className={cx("v31-bare", mono && "mono")} aria-invalid={!!error || undefined} {...input} />
        {after && <span className="r">{after}</span>}
      </div>
    </Field>
  );
}

export function Toggle({
  on,
  onChange,
  label,
  disabled,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      className={cx("toggle", on && "on", disabled && "dis", "sa-toggle")}
      onClick={() => onChange(!on)}
    />
  );
}

/** A button that opens the file picker for one image. */
export function PickImage({ onFile, children, ...btn }: BtnProps & { onFile: (file: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Btn {...btn} onClick={() => ref.current?.click()}>
        {children}
      </Btn>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </>
  );
}

/**
 * An image file as a centred square of `size` px, WebP (PNG where the browser
 * can't encode WebP). Profile pictures and logos never need more, and it keeps
 * what gets stored small whatever was picked.
 */
export async function squareImage(file: File, size: number): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Pick an image file.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Pick an image under 10 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This image can't be read. Try a PNG or a JPEG.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't resize images.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  if (blob?.type === "image/webp") return blob;
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("This image can't be read."))), "image/png"),
  );
}

/** squareImage as a data URL, for products that keep small images in their database. */
export async function squareImageDataUrl(file: File, size: number): Promise<string> {
  const blob = await squareImage(file, size);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("This image can't be read."));
    reader.readAsDataURL(blob);
  });
}

/** The error's own words when it has some. */
export const errText = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;
