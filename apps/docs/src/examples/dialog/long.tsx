import { Button } from "@openinary/design/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@openinary/design/dialog";

const SIZES = [320, 480, 640, 768, 960, 1080, 1200, 1440, 1600, 1920, 2048, 2400, 2560, 2880, 3200, 3840];

export default function DialogLong() {
  return (
    <Dialog>
      <DialogTrigger render={<Button>Cached versions</Button>} />
      <DialogContent
        title="Cached versions of hero-banner.jpg"
        description="Each one is made on its first visit, then served from the cache."
        footer={<DialogClose render={<Button>Done</Button>} />}
      >
        <ul className="m-0 flex list-none flex-col p-0">
          {SIZES.map((width) => (
            <li key={width} className="flex justify-between gap-4 border-b border-oi-line-weak py-2.5 text-oi-meta last:border-0">
              <span>w_{width},f_webp</span>
              <span className="text-oi-ink-weak tabular-nums">{Math.round(width / 7)} KB</span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
