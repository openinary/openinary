import { AlertDialog, AlertDialogContent } from "@openinary/design/alert-dialog";
import { Button } from "@openinary/design/button";
import { Drawer, DrawerContent, DrawerTrigger } from "@openinary/design/drawer";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@openinary/design/menu";
import { Copy, Ellipsis, Trash2 } from "lucide-react";
import { useState } from "react";

export default function DrawerNested() {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger render={<Button>Open details</Button>} />
      <DrawerContent
        title="product-tour.mp4"
        description="Marketing assets"
        footer={
          <Menu>
            <MenuTrigger render={<Button icon={<Ellipsis />}>More</Button>} />
            <MenuContent align="end">
              <MenuItem icon={<Copy />}>Copy URL</MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash2 />} danger onClick={() => setDeleting(true)}>
                Delete
              </MenuItem>
            </MenuContent>
          </Menu>
        }
      >
        <p className="m-0 text-oi-body text-oi-ink-soft">1920 x 1080, 42 seconds, 18.4 MB.</p>
        <AlertDialog open={deleting} onOpenChange={setDeleting}>
          <AlertDialogContent
            title="Delete product-tour.mp4?"
            description="Its URL stops working at once. This cannot be undone."
            action="Delete file"
            onAction={() => setOpen(false)}
          />
        </AlertDialog>
      </DrawerContent>
    </Drawer>
  );
}
