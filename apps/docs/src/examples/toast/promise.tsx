import { Button } from "@openinary/design/button";
import { toast } from "@openinary/design/toast";

const upload = () => new Promise<number>((resolve) => setTimeout(() => resolve(4), 2000));

export default function ToastPromise() {
  return (
    <Button
      onClick={() =>
        toast.promise(upload, {
          loading: "Uploading 4 files",
          success: (count) => `${count} files uploaded`,
          error: "The upload stopped. Try again.",
        })
      }
    >
      Upload
    </Button>
  );
}
