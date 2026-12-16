// The rules of openinary-design-check: what the types cannot say about a
// screen built on @openinary/design. Each message names the way out.
import ts from "typescript";

const OURS = "@openinary/design/";

// What a component takes in className: its size in the layout, its margins,
// its place. Paint, padding, type, radius and height belong to its props.
const LAYOUT = [
  /^-?m[trblxyse]?-/,
  /^(min-|max-)?w-/,
  /^(flex-(1|auto|initial|none)|grow|shrink|basis-|order-)/,
  /^(self|justify-self|place-self)-/,
  /^(col|row)-/,
  /^(static|relative|absolute|fixed|sticky)$/,
  /^-?(inset|top|right|bottom|left|start|end|z)-/,
  /^(hidden|block|inline-block|inline|flex|inline-flex|contents)$/,
  /^(sr-only|not-sr-only)$/,
];
const LAYOUT_STYLE = /^(margin|(min|max)?width$|(min|max)Width$|flex$|flex(Grow|Shrink|Basis)$|order$|(align|justify|place)Self$|grid(Column|Row|Area)|position$|top$|right$|bottom$|left$|inset|zIndex$|view|--)/;

const PALETTE =
  /^(bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret|placeholder)-(black|white|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)(\/|$)/;
const RAW_COLOR = /#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch|oklab|lab|lch)a?\(/i;

// A native control, and what draws it here.
const NATIVE = { button: "Button", select: "Select", textarea: "Textarea", dialog: "Dialog", table: "Table or DocsTable", meter: "Meter" };
const NATIVE_INPUT = { checkbox: "Checkbox or Switch", radio: "Radio", range: "Slider", number: "NumberInput", color: "ColorPicker", date: "DatePicker", file: "Dropzone" };

// Areas that draw nothing: their className takes any class made of tokens.
const PLAIN = new Set(["ContextMenuTrigger", "ScrollArea", "TabsPanel"]);

/** `md:hover:bg-[#fff]!` is `bg-[#fff]`. */
function bare(cls) {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < cls.length; i++) {
    if (cls[i] === "[" || cls[i] === "(") depth++;
    else if (cls[i] === "]" || cls[i] === ")") depth--;
    else if (cls[i] === ":" && depth === 0) start = i + 1;
  }
  return cls.slice(start).replace(/^!|!$/g, "");
}

/** Every problem in one file: `{ line, rule, message }`. */
export function check(code, file = "screen.tsx") {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines = code.split("\n");
  const found = [];
  const components = new Set();

  for (const s of source.statements)
    if (ts.isImportDeclaration(s) && s.moduleSpecifier.text?.startsWith(OURS)) {
      const named = s.importClause?.namedBindings;
      if (named && ts.isNamedImports(named)) for (const e of named.elements) components.add(e.name.text);
    }

  const report = (node, rule, message) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    // {/* design-check-ignore no-raw-color: a brand logo keeps its color */}
    // `rule` is one of the fixed names below.
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    const ignored = new RegExp(`design-check-ignore\\s+${rule}:\\s*\\S`);
    if (!ignored.test(lines[line]) && !ignored.test(lines[line - 1] ?? "")) found.push({ line: line + 1, rule, message });
  };

  /** The strings an attribute can evaluate to, wherever they are in it. */
  const strings = (node, out = []) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) out.push([node, node.text]);
    // `size === "small" && "w-40"`: what is compared is not a class.
    if (ts.isBinaryExpression(node) && /^[=!]==?$/.test(node.operatorToken.getText())) return out;
    // Braces: forEachChild stops at the first truthy answer.
    node.forEachChild((n) => {
      strings(n, out);
    });
    return out;
  };

  const visit = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText();
      const attrs = Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute).map((a) => [a.name.getText(), a]));
      const value = (name) => attrs[name]?.initializer && (ts.isJsxExpression(attrs[name].initializer) ? attrs[name].initializer.expression?.getText() : attrs[name].initializer.getText());
      const ours = components.has(tag);
      const styled = ours && !PLAIN.has(tag);

      for (const [at, text] of attrs.className ? strings(attrs.className) : [])
        for (const cls of text.split(/\s+/).filter(Boolean)) {
          const name = bare(cls);
          if (RAW_COLOR.test(name) || PALETTE.test(name)) report(at, "no-raw-color", `"${cls}" is not a token. Use one of the oi classes, such as text-oi-ink-weak or bg-oi-card.`);
          else if (styled && !LAYOUT.some((r) => r.test(name)))
            report(at, "no-restyle", `<${tag}> does not take "${cls}". className is for width, margin and position: look for a prop, or put the class on your own element around it.`);
        }

      const style = attrs.style?.initializer?.expression;
      if (style && ts.isObjectLiteralExpression(style))
        for (const p of style.properties) {
          const name = p.name?.getText().replace(/["']/g, "") ?? "";
          if (p.initializer && strings(p.initializer).some(([, t]) => RAW_COLOR.test(t))) report(p, "no-raw-color", `style.${name} has a raw color. Use a token: var(--oi-...).`);
          else if (styled && name && !LAYOUT_STYLE.test(name)) report(p, "no-restyle", `<${tag}> does not take style.${name}. Only width, margin and position.`);
        }

      if (value("loading") && value("loading") === value("disabled"))
        report(attrs.disabled, "loading-disables", `loading already stops the clicks, and keeps the focus. Drop disabled={${value("disabled")}}.`);

      if (ours && tag === "Button" && /^(\(\w*\)|\w+)\s*=>\s*\{?\s*(void\s+)?((router|navigation)\.(push|replace)\(|navigate\(|(window\.)?location\.(href\s*=|assign\())[^;]*;?\s*\}?$/.test(value("onClick") ?? ""))
        report(attrs.onClick, "no-onclick-navigation", "This button only navigates: make it a link, with render={<a href=... />} nativeButton={false}, so it opens in a new tab.");

      const native = tag === "input" ? (NATIVE_INPUT[value("type")?.replace(/["']/g, "")] ?? (/hidden/.test(value("type") ?? "") ? undefined : "Input")) : NATIVE[tag];
      // `render={<button />}` hands the element to a component that draws it.
      const handed = ts.isJsxExpression(node.parent) && ts.isJsxAttribute(node.parent.parent) && node.parent.parent.name.getText() === "render";
      if (native && !handed) report(node, "no-native-control", `<${tag}> has no style of ours and no state. Use ${native}.`);
    }
    node.forEachChild(visit);
  };
  visit(source);
  return found;
}
