import { SiteShell } from "@/components/site/shell";
import { Container, H1 } from "@/components/site/ui";

/**
 * Shell for the text pages (compare, legal, terms, privacy): the site's
 * header and footer around a narrower reading column.
 */
export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <SiteShell>
      <Container className="pb-20">{children}</Container>
    </SiteShell>
  );
}

/** Page opener: a small label, the title, an optional line. `children` render above, for a back link. */
export function PageIntro({
  eyebrow,
  title,
  lede,
  children,
}: {
  eyebrow: string;
  title: string;
  lede?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="hero-compact min-h-[320px] pt-16 md:pt-[90px]">
      {children}
      <p className="text-[14px] leading-5 text-lede">{eyebrow}</p>
      <H1 className="mt-3 max-w-[22ch]">{title}</H1>
      {lede ? <p className="mt-5 max-w-[520px] text-[16px] leading-[26px] tracking-[-0.01em] text-lede">{lede}</p> : null}
    </div>
  );
}
