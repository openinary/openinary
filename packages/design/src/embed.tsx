import { ArrowUpRight, ChevronRight, Download } from "lucide-react";
import { cx } from "./cx";
import { MiddleTruncation } from "./middle-truncation";

export interface EmbedProps extends Omit<React.ComponentProps<"a">, "title" | "children" | "media"> {
  /** Where the card goes, or the file it downloads. */
  href: string;
  /** The name of the page or of the file. A file name loses its middle, not its extension. */
  title: string;
  /** Under the title, two lines at most: what it is, or `PDF, 2.4 MB`. */
  description?: React.ReactNode;
  /** At the start: an icon, or an `<img alt="">` that fills the square. */
  media?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** A link or a file as a card on its own line. The whole card is one link. Pass `download` for a file. */
export function Embed({ href, title, description, media, className, ...props }: EmbedProps) {
  const file = props.download != null && props.download !== false;
  const External = /^(https?:)?\/\//.test(href) ? ArrowUpRight : ChevronRight;
  return (
    <a {...props} href={href} className={cx("oi-embed oi-root oi-focus", className)}>
      {media && <span className="oi-embed-media">{media}</span>}
      <span className="oi-embed-text">
        {file ? (
          <MiddleTruncation className="oi-embed-title">{title}</MiddleTruncation>
        ) : (
          <span className="oi-embed-title oi-truncate">{title}</span>
        )}
        {description && <span className="oi-embed-description">{description}</span>}
      </span>
      {file ? <Download className="oi-embed-go" /> : <External className="oi-embed-go oi-flip" />}
    </a>
  );
}
