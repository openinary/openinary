import { ApiField, ApiFieldList } from "@openinary/design/api-field";
import { Badge } from "@openinary/design/badge";

export default function ApiFieldRequest() {
  return (
    <ApiFieldList className="mx-auto max-w-[640px]">
      <ApiField name="files" type="file[]" required>
        One or more files, up to 100 MB each. Repeat the field to send several.
      </ApiField>
      <ApiField name="folder" type="string" default="/">
        Where to store them in the bucket. Folders that do not exist are created.
      </ApiField>
      <ApiField name="expiresIn" type="integer" end={<Badge size="small">Cloud</Badge>}>
        Seconds before a signed URL stops answering, from <code>60</code> to <code>604800</code>.
      </ApiField>
      <ApiField name="public_id" type="string" deprecated>
        Use the path of the file.
      </ApiField>
    </ApiFieldList>
  );
}
