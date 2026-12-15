import { Dropzone, formatBytes } from "@openinary/design/dropzone";
import { Field } from "@openinary/design/field";
import { useState } from "react";

const MB = 1024 ** 2;

export default function DropzoneBasic() {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
      <Field label="Add to Marketing assets" error={error}>
        <Dropzone
          multiple
          accept="image/*,video/*"
          maxSize={100 * MB}
          hint="Images and videos, up to 100 MB each"
          onFiles={(added, refused) => {
            setFiles([...files, ...added]);
            setError(refused.map((file) => file.message).join(" "));
          }}
        />
      </Field>
      {files.map((file, i) => (
        <div key={i} className="flex justify-between gap-4 text-oi-meta text-oi-ink">
          <span className="truncate">{file.name}</span>
          <span className="shrink-0 text-oi-ink-weak">{formatBytes(file.size)}</span>
        </div>
      ))}
    </div>
  );
}
