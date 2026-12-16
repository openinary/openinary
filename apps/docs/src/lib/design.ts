/**
 * What the design system's pages show, read off @openinary/design so no page
 * retypes it: the source of each example, the props of each component
 * (props.json, generated from the types) and the tokens (tokens.css).
 * astro.config.ts renders the same three in the Markdown versions.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

export interface PropDoc {
  name: string;
  type: string;
  required?: true;
  default?: string;
  description: string;
  /** Passed through to Base UI. */
  inherited?: true;
}
export interface ComponentDoc {
  file: string;
  description: string;
  props: PropDoc[];
}
export interface Token {
  name: string;
  light: string;
  /** Unset when dark does not change it. */
  dark?: string;
  note?: string;
}

// Both `astro dev` and `astro build` run in apps/docs.
const require = createRequire(join(process.cwd(), "package.json"));
const read = (path: string) => readFileSync(path, "utf8");

export function exampleSource(id: string): string {
  return read(join(process.cwd(), "src/examples", `${id}.tsx`)).trim();
}

export function componentDoc(name: string): ComponentDoc {
  const all = JSON.parse(read(require.resolve("@openinary/design/props.json"))) as Record<string, ComponentDoc>;
  if (!(name in all)) throw new Error(`<Props of="${name}" />: not in packages/design/props.json. Run node scripts/props.mjs there.`);
  return all[name];
}

/** Tokens whose name, without `--oi-`, matches the pattern, in the order of the file. */
export function tokens(match: string): Token[] {
  const css = read(require.resolve("@openinary/design/tokens.css"));
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return css.slice(start, css.indexOf("\n}", start));
  };
  const parse = (text: string) =>
    [...text.matchAll(/^ {2}--oi-([\w-]+):\s*([^;]+);(?:[ \t]*\/\*\s*(.*?)\s*\*\/)?/gm)].map(([, name, value, note]) => ({ name, value, note }));
  const dark = new Map(parse(block('[data-mode="dark"]')).map((t) => [t.name, t.value]));
  // `match` is written in our own pages, and read at build time.
  // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
  const found = [...parse(block('[data-mode="light"]')), ...parse(block("\n:root"))].filter((t) => new RegExp(`^(?:${match})$`).test(t.name));
  if (!found.length) throw new Error(`<Tokens match="${match}" />: no token of @openinary/design matches`);
  return found.map(({ name, value, note }) => ({ name: `--oi-${name}`, light: value, dark: dark.get(name), note }));
}

const cell = (text: string) => text.replaceAll("|", "\\|");
const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
const table = (head: string[], rows: string[][]) => `${[row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n")}\n`;

export function propsMarkdown(name: string): string {
  const { description, props } = componentDoc(name);
  if (!props.length) return `\`${name}\`: ${description} It takes no props of its own.\n`;
  return `\`${name}\`: ${description}\n\n${table(
    ["Prop", "Type", "Default", "Description"],
    props.map((p) => [`\`${p.name}\`${p.required ? " (required)" : ""}`, `\`${cell(p.type)}\``, p.default ? `\`${cell(p.default)}\`` : "", cell(p.description)]),
  )}`;
}

export function tokensMarkdown(match: string): string {
  return table(
    ["Token", "Light", "Dark", "Use"],
    tokens(match).map((t) => [`\`${t.name}\``, `\`${t.light}\``, `\`${t.dark ?? t.light}\``, t.note ?? ""]),
  );
}
