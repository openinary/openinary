import { Button } from "@openinary/design/button";
import { Drawer, DrawerClose, DrawerContent, DrawerTrigger } from "@openinary/design/drawer";
import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";
import { useState } from "react";

const FIELDS = [
  ["Connection name", "Product photos"],
  ["Endpoint", "https://s3.eu-west-3.amazonaws.com"],
  ["Region", "eu-west-3"],
  ["Bucket", "acme-product-photos"],
  ["Folder", "public/"],
  ["Access key ID", "AKIA..."],
  ["Secret access key", "Shown once by your provider"],
  ["Public URL", "https://cdn.example.com"],
  ["Cache folder", "_cache/"],
  ["Largest file", "50 MB"],
];

export default function DrawerForm() {
  const [open, setOpen] = useState(false);
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger render={<Button>Connect a bucket</Button>} />
      <DrawerContent
        title="Connect a bucket"
        description="Files stay in your bucket. Openinary only reads them and writes its cache."
        footer={
          <>
            <DrawerClose render={<Button>Cancel</Button>} />
            <Button variant="primary" type="submit" form="connect-bucket">
              Connect
            </Button>
          </>
        }
      >
        <form
          id="connect-bucket"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
        >
          {FIELDS.map(([label, placeholder]) => (
            <Field key={label} label={label}>
              <Input placeholder={placeholder} />
            </Field>
          ))}
        </form>
      </DrawerContent>
    </Drawer>
  );
}
