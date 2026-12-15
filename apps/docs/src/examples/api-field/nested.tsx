import { ApiField, ApiFieldList } from "@openinary/design/api-field";

export default function ApiFieldNested() {
  return (
    <ApiFieldList className="mx-auto max-w-[640px]">
      <ApiField name="success" type="boolean">
        False when at least one file was refused.
      </ApiField>
      <ApiField
        name="files"
        type="object[]"
        defaultOpen
        fields={
          <>
            <ApiField name="path" type="string">
              The place of the file in the bucket, folder included.
            </ApiField>
            <ApiField name="size" type="integer">
              In bytes.
            </ApiField>
            <ApiField
              name="dimensions"
              type="object | null"
              fields={
                <>
                  <ApiField name="width" type="integer">In pixels.</ApiField>
                  <ApiField name="height" type="integer">In pixels.</ApiField>
                </>
              }
            >
              Images and videos only.
            </ApiField>
          </>
        }
      >
        One entry per file, in the order they were sent.
      </ApiField>
    </ApiFieldList>
  );
}
