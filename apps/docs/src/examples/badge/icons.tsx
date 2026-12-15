import { Badge } from "@openinary/design/badge";
import { Spinner } from "@openinary/design/spinner";
import { File, Film, Folder, Image } from "lucide-react";

export default function BadgeIcons() {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge square="image" icon={<Image />}>
          Image
        </Badge>
        <Badge square="video" icon={<Film />}>
          Video
        </Badge>
        <Badge square="file" icon={<File />}>
          File
        </Badge>
        <Badge square="folder" icon={<Folder />}>
          Folder
        </Badge>
        <Badge mono>w_800,f_webp</Badge>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge square="success">Connected</Badge>
        <Badge square="warning">Not answering</Badge>
        <Badge dot="success">Healthy</Badge>
        <Badge dot="danger">Failed</Badge>
        <Badge icon={<Spinner size={11} label={null} />}>Processing</Badge>
      </div>
    </div>
  );
}
