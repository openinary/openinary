import { Alert } from "@openinary/design/alert";

export default function AlertTones() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3">
      <Alert>Files in this bucket are public: anyone with the URL can open them.</Alert>
      <Alert tone="info" title="A new version is available">
        Restart the server to install Openinary 0.13.0.
      </Alert>
      <Alert tone="success" title="Domain verified">
        media.example.com now serves your files.
      </Alert>
      <Alert tone="warning" title="92% of the storage is used">
        Uploads stop at 100 GB. Delete files or raise the limit.
      </Alert>
      <Alert tone="danger" title="The bucket cannot be reached">
        Amazon S3 refused the access key. Create a new one and paste it in the settings.
      </Alert>
    </div>
  );
}
