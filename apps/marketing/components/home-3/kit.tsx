import { Container, H1, H2, StartButtons, TextLink } from "@/components/site/ui";
import { cn } from "@/lib/utils";
import { links3 } from "./links";

/** Title, words, way out, stacked: for the half of a Split, or a page's opening. Same type as the homepage. */
export function Head({ as = "h2", title, children, more, className }: { as?: "h1" | "h2"; title: React.ReactNode; children?: React.ReactNode; more?: { href: string; label: string }; className?: string }) {
  const Title = as === "h1" ? H1 : H2;
  return (
    <div className={className}>
      <Title>{title}</Title>
      {children ? <div className="mt-5 flex max-w-[460px] flex-col gap-4 text-[16px] leading-[26px] tracking-[-0.01em] text-pretty text-ink-muted">{children}</div> : null}
      {more ? (
        <TextLink href={more.href} className="mt-6">
          {more.label}
        </TextLink>
      ) : null}
    </div>
  );
}

export function Block({ id, children, className }: { id?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={cn("scroll-mt-20 pt-[110px] md:pt-[140px]", className)}>
      <Container>{children}</Container>
    </section>
  );
}

/** Words on the left, the thing itself on the right. */
export function Split({ children, aside }: { children: React.ReactNode; aside: React.ReactNode }) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-16">
      <div>{children}</div>
      <div className="min-w-0">{aside}</div>
    </div>
  );
}

export function Cta({ location, className }: { location: string; className?: string }) {
  return <StartButtons location={location} secondary={{ href: links3.playground, label: "Open the playground", event: "playground_clicked" }} className={className} />;
}
