import { Button } from "@openinary/design/button";
import { toast } from "@openinary/design/toast";

export default function ToastAction() {
  const move = () =>
    toast.success("3 files moved to Archive", {
      duration: 8000,
      action: { label: "Undo", onClick: () => toast("3 files are back in campaigns/spring") },
    });

  return <Button onClick={move}>Move to Archive</Button>;
}
