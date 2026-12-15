import { Alert } from "@openinary/design/alert";
import { Link } from "@openinary/design/link";

export default function LinkInAnAlert() {
  return (
    <Alert tone="warning" title="This key expires in 3 days" className="mx-auto max-w-lg">
      Apps that use it will stop loading images.{" "}
      <Link href="#keys" tone="quiet">
        Create a new key
      </Link>
    </Alert>
  );
}
