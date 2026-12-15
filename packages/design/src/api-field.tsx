import { ChevronRight } from "lucide-react";
import { Children, Fragment, isValidElement } from "react";
import { cx } from "./cx";

export interface ApiFieldListProps extends React.ComponentProps<"ul"> {
  /** `ApiField`s, in the order of the request or the response. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** The box around the fields of one object. A single field also goes in a list. */
export function ApiFieldList({ className, ...props }: ApiFieldListProps) {
  // `role`: Safari forgets that a list without bullets is one.
  return <ul role="list" {...props} className={cx("oi-api-fields oi-root", className)} />;
}

export interface ApiFieldProps extends Omit<React.ComponentProps<"li">, "className"> {
  /** The key as the API spells it. */
  name: string;
  /** The type, in your own words: `integer`, `"webp" | "avif"`, `object[]`. */
  type: string;
  /** The request fails without it. */
  required?: boolean;
  /** Still answers, do not start using it. Say what replaces it in the description. */
  deprecated?: boolean;
  /** What the API uses when the field is left out. */
  default?: string;
  /** At the end of the row: a `Badge`, such as the plan it needs. */
  end?: React.ReactNode;
  /** What it does, its limits, an example. Text, or paragraphs, lists and code. */
  children?: React.ReactNode;
  /** The fields of an object: more `ApiField`s, folded under this one. */
  fields?: React.ReactNode;
  /** Starts with its `fields` open. */
  defaultOpen?: boolean;
}

/** The fields themselves, out of the fragments that hold them. */
const flat = (nodes: React.ReactNode): React.ReactElement<ApiFieldProps>[] =>
  Children.toArray(nodes).flatMap((node) => {
    if (!isValidElement<ApiFieldProps>(node)) return [];
    return node.type === Fragment ? flat((node.props as { children?: React.ReactNode }).children) : [node];
  });

/** One parameter of a request, or one field of a response. */
export function ApiField({ name, type, required, deprecated, default: fallback, end, children, fields, defaultOpen, ...props }: ApiFieldProps) {
  const items = flat(fields);
  return (
    <li {...props} className="oi-api-field">
      <div className="oi-api-field-head">
        <code className="oi-api-field-name" data-deprecated={deprecated ? "" : undefined}>
          {name}
        </code>
        <span className="oi-api-field-type" dir="ltr">
          {type}
        </span>
        {required && <span className="oi-api-field-flag">Required</span>}
        {deprecated && (
          <span className="oi-api-field-flag" data-tone="warning">
            Deprecated
          </span>
        )}
        {end && <span className="oi-api-field-end">{end}</span>}
      </div>
      {children != null && <div className="oi-api-field-text">{children}</div>}
      {fallback !== undefined && (
        <div className="oi-api-field-text">
          Default: <code>{fallback}</code>
        </div>
      )}
      {items.length > 0 && (
        // <details>: find in page and a link to a field inside both open it.
        <details className="oi-api-field-more" open={defaultOpen}>
          <summary className="oi-focus">
            <ChevronRight className="oi-flip" />
            <span>
              {items.length} {items.length === 1 ? "field" : "fields"}
              <span className="oi-sr-only"> in {name}</span>
            </span>
            <span className="oi-api-field-peek oi-truncate" aria-hidden>
              {items.map((f) => f.props.name).filter(Boolean).join(", ")}
            </span>
          </summary>
          <ApiFieldList>{fields}</ApiFieldList>
        </details>
      )}
    </li>
  );
}
