export interface HighlightProps extends Omit<React.ComponentProps<"mark">, "className"> {
  /** What the color says. `neutral` and `accent` say nothing but "look here". */
  tone?: "neutral" | "accent" | "success" | "warning" | "danger";
  /** Colors the letters instead of what is behind them. */
  text?: boolean;
  /** A few words of a sentence. */
  children: React.ReactNode;
}

/** A few words that stand out in a sentence. */
export function Highlight({ tone = "accent", text, ...props }: HighlightProps) {
  return <mark {...props} className="oi-highlight" data-tone={tone} data-text={text ? "" : undefined} />;
}
