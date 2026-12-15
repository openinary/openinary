import { Button } from "@openinary/design/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@openinary/design/dialog";
import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";
import { useState } from "react";

export default function DialogForm() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("Marketing assets");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button>Rename bucket</Button>} />
      <DialogContent
        size="small"
        title="Rename bucket"
        description="Only its name in Openinary changes. URLs and files stay the same."
        footer={
          <>
            <DialogClose render={<Button>Cancel</Button>} />
            <Button variant="primary" type="submit" form="rename-bucket" disabled={!name.trim()}>
              Save
            </Button>
          </>
        }
      >
        <form
          id="rename-bucket"
          onSubmit={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
        >
          <Field label="Name">
            <Input value={name} onValueChange={setName} maxLength={60} />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
