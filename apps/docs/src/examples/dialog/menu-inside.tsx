import { Button } from "@openinary/design/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@openinary/design/dialog";
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@openinary/design/menu";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

export default function DialogMenuInside() {
  const [format, setFormat] = useState("WebP");
  return (
    <Dialog>
      <DialogTrigger render={<Button>Download</Button>} />
      <DialogContent
        size="small"
        title="Download 3 files"
        footer={
          <>
            <DialogClose render={<Button>Cancel</Button>} />
            <DialogClose render={<Button variant="primary">Download</Button>} />
          </>
        }
      >
        <div className="flex items-center justify-between gap-4">
          <span>Format</span>
          <Menu>
            <MenuTrigger render={<Button iconEnd={<ChevronDown />}>{format}</Button>} />
            <MenuContent align="end" minWidth={140}>
              <MenuRadioGroup value={format} onValueChange={setFormat}>
                {["Original", "WebP", "AVIF", "PNG"].map((f) => (
                  <MenuRadioItem key={f} value={f} closeOnClick>
                    {f}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuContent>
          </Menu>
        </div>
      </DialogContent>
    </Dialog>
  );
}
