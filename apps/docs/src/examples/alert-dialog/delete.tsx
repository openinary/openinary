import { AlertDialog, AlertDialogContent, AlertDialogTrigger } from "@openinary/design/alert-dialog";
import { Button } from "@openinary/design/button";

// Stands in for your API.
const deleteFile = () => new Promise((resolve) => setTimeout(resolve, 1200));

export default function AlertDialogDelete() {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="danger-secondary">Delete file</Button>} />
      <AlertDialogContent
        title="Delete hero-banner.jpg?"
        description="Its URL and its 12 cached versions stop working at once. This cannot be undone."
        action="Delete file"
        onAction={deleteFile}
      />
    </AlertDialog>
  );
}
