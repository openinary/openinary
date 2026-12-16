import { AlertDialog, AlertDialogContent, AlertDialogTrigger } from "@openinary/design/alert-dialog";
import { Button } from "@openinary/design/button";

const deleteBucket = () => new Promise((resolve) => setTimeout(resolve, 1200));

export default function AlertDialogTypeToConfirm() {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="danger-secondary">Delete bucket</Button>} />
      <AlertDialogContent
        title="Delete this bucket?"
        description="It holds 1,284 files (3.2 GB). Every URL that uses them stops working. This cannot be undone."
        confirmText="marketing-assets"
        action="Delete bucket"
        onAction={deleteBucket}
      />
    </AlertDialog>
  );
}
