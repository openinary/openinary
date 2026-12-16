import { Button } from "@openinary/design/button";
import { toast } from "@openinary/design/toast";

export default function ToastTypes() {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button onClick={() => toast.success("URL copied")}>Success</Button>
      <Button onClick={() => toast.error("Could not upload hero-banner.jpg", { description: "The file is over the 50 MB limit of this bucket." })}>
        Error
      </Button>
      <Button onClick={() => toast.warning("90% of your bandwidth is used")}>Warning</Button>
      <Button onClick={() => toast.info("A new version of Openinary is out")}>Info</Button>
      <Button onClick={() => toast("Switched to Marketing assets")}>Plain</Button>
    </div>
  );
}
