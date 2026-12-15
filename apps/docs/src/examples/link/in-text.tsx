import { Link } from "@openinary/design/link";

export default function LinkInText() {
  return (
    <div className="flex max-w-md flex-col gap-3">
      <p className="text-oi-body">
        Every file has a public URL. Add a transformation to it, as explained in the{" "}
        <Link href="/docs/quickstart">quickstart</Link>, or read the source on{" "}
        <Link href="https://github.com/openinary/openinary" external>
          GitHub
        </Link>
        .
      </p>
      <p className="text-oi-meta text-oi-ink-weak">
        By uploading you accept the{" "}
        <Link href="#terms" tone="quiet">
          terms of the workspace
        </Link>
        .
      </p>
    </div>
  );
}
