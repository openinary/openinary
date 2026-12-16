import { Dropzone } from "@openinary/design/dropzone";
import { Field } from "@openinary/design/field";

export default function DropzoneStates() {
  return (
    <div className="grid w-full gap-4 sm:grid-cols-2">
      <Field label="Watermark" error="logo.psd is not an accepted type. Use a PNG or an SVG.">
        <Dropzone accept=".png,.svg" hint="PNG or SVG" onFiles={() => {}} />
      </Field>
      <Field label="Upload" disabled>
        <Dropzone multiple hint="The bucket is full. Delete files or raise the limit." onFiles={() => {}} />
      </Field>
    </div>
  );
}
