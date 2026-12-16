import { AlertDialog, AlertDialogContent, AlertDialogTrigger } from "@openinary/design/alert-dialog";
import { Button } from "@openinary/design/button";

const revokeKey = async () => {
  await new Promise((resolve) => setTimeout(resolve, 900));
  throw new Error("The server did not answer. The key still works.");
};

export default function AlertDialogFailure() {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button>Revoke key</Button>} />
      <AlertDialogContent
        title="Revoke Production website?"
        description="Requests signed with this key fail from now on."
        action="Revoke key"
        onAction={revokeKey}
      />
    </AlertDialog>
  );
}
