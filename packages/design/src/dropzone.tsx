"use client";

import { Field } from "@base-ui/react/field";
import { Upload } from "lucide-react";
import { useState } from "react";
import { cx } from "./cx";
import { type FileRefusal, type RefusedFile, sortFiles } from "./files";

export { formatBytes } from "./files";
export type { FileRefusal, RefusedFile };

export interface DropzoneProps {
  /** Called with the files to send, and the ones that were refused, each with a `message` to show. */
  onFiles: (files: File[], refused: RefusedFile[]) => void;
  /** Types and extensions, as in the HTML attribute: `image/*,video/mp4,.heic`. Also applied to what is dropped. */
  accept?: string;
  /** The most one file can weigh, in bytes. */
  maxSize?: number;
  /** More than one file at a time. */
  multiple?: boolean;
  /** Takes nothing: say why in `hint`. */
  disabled?: boolean;
  /** One short line, above a list of files that has started. */
  compact?: boolean;
  /** What to do. Put the word that says it can be clicked in a `<u>`: it is drawn in blue. */
  label?: React.ReactNode;
  /** What is accepted, in words: "Images and videos, up to 100 MB". Not shown when `compact`. */
  hint?: React.ReactNode;
  /** Names it when there is no `Field` around it and the label does not say enough. */
  "aria-label"?: string;
  /** Width, margin and position only. */
  className?: string;
}

const plural = (n: number) => `${n} file${n === 1 ? "" : "s"}`;

/** A place to drop files, or to click to choose them. It hands them over: the upload is yours. */
export function Dropzone({
  onFiles,
  accept,
  maxSize,
  multiple,
  disabled,
  compact,
  label,
  hint,
  className,
  ...props
}: DropzoneProps) {
  const [over, setOver] = useState(false);
  const [said, setSaid] = useState("");

  const text = label ?? (
    <>
      {compact ? "Drop more files or " : multiple ? "Drop files here or " : "Drop a file here or "}
      <u>browse</u>
    </>
  );

  const take = (list: FileList | null) => {
    if (!list?.length) return;
    const { taken, refused } = sortFiles([...list], { accept, maxSize, multiple });
    setSaid([taken.length && `${plural(taken.length)} added.`, refused.length && `${plural(refused.length)} refused.`].filter(Boolean).join(" "));
    onFiles(taken, refused);
  };

  return (
    <label className={cx("oi-dropzone oi-root", className)} data-compact={compact ? "" : undefined} data-over={over ? "" : undefined}>
      <Upload />
      <span className="oi-dropzone-text">
        <span className="oi-dropzone-label">{text}</span>
        {hint && !compact && <span className="oi-dropzone-hint">{hint}</span>}
      </span>
      {/* The native input, invisible over the whole area: the click, the keyboard and the drop land on it. */}
      <Field.Control
        {...props}
        type="file"
        className="oi-dropzone-input"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          take(event.currentTarget.files);
          // So that the same file can be chosen again.
          event.currentTarget.value = "";
        }}
        onDragEnter={() => setOver(true)}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          // The browser would ignore `accept`, and every file after the first.
          event.preventDefault();
          setOver(false);
          take(event.dataTransfer.files);
        }}
        onPaste={(event) => take(event.clipboardData.files)}
      />
      <span className="oi-sr-only" role="status">
        {said}
      </span>
    </label>
  );
}
