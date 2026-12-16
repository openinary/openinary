// Writes props.json: every exported component with its props, read from the
// types and their TSDoc. The docs tables and the agent docs render it.
//   node scripts/props.mjs          write
//   node scripts/props.mjs --check  fail if the committed file is stale
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const out = new URL("../props.json", import.meta.url);

// Escape hatches of Base UI that a screen has no reason to pass.
const HIDDEN = new Set(["ref", "key", "render", "style", "nativeButton", "actionsRef", "handle", "triggerId", "defaultTriggerId", "payload"]);

export function readProps() {
  const files = readdirSync(src).filter((f) => f.endsWith(".tsx")).sort();
  const config = ts.parseJsonConfigFileContent(
    ts.readConfigFile(fileURLToPath(new URL("../tsconfig.json", import.meta.url)), ts.sys.readFile).config,
    ts.sys,
    fileURLToPath(new URL("..", import.meta.url)),
  );
  const program = ts.createProgram(files.map((f) => src + f), config.options);
  const checker = program.getTypeChecker();
  const text = (parts) => ts.displayPartsToString(parts).replace(/\s*\n\s*/g, " ").replace(/\s*[\u2013\u2014]\s*/g, ", ").trim();
  const isOurs = (d) => d?.getSourceFile().fileName.startsWith(src);

  /** The type as written, with our own unions spelled out. */
  function typeText(symbol, node) {
    const decl = symbol.declarations?.find((d) => ts.isPropertySignature(d) && d.type);
    const type = checker.getTypeOfSymbolAtLocation(symbol, node);
    const written = decl?.type;
    const alias = written && ts.isTypeReferenceNode(written) && checker.getSymbolAtLocation(written.typeName);
    const literals = alias && isOurs(alias.declarations?.[0]) && type.isUnion() && checker.getNonNullableType(type);
    // Ours, or `Base.Positioner.Props["align"]`: say the values, not the path to them.
    const spell = literals || (isOurs(decl) && /^Base\./.test(written?.getText() ?? "") && type.isUnion() && checker.getNonNullableType(type));
    const raw =
      spell && spell.isUnion() && spell.types.every((t) => t.isLiteral())
        ? spell.types.map((t) => checker.typeToString(t)).join(" | ")
        : (written?.getText() ?? checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation));
    return raw.replace(/\s+/g, " ").replace(/ \| undefined$/, "").replace(/^\| /, "").replace(/^\((.*=> void)\)$/, "$1").replace(/BaseUIComponentProps<[^>]*>\['onClick'\]/, "React.MouseEventHandler");
  }

  /** `size = "base"` in the parameters of the component. */
  function defaults(fn) {
    const found = {};
    const param = fn && ts.isFunctionLike(fn) ? fn.parameters[0]?.name : undefined;
    if (param && ts.isObjectBindingPattern(param))
      for (const el of param.elements) if (el.initializer) found[(el.propertyName ?? el.name).getText()] = el.initializer.getText();
    return found;
  }

  const components = {};
  for (const file of files) {
    const source = program.getSourceFile(src + file);
    const exported = checker
      .getExportsOfModule(checker.getSymbolAtLocation(source))
      .sort((a, b) => (a.declarations?.[0]?.pos ?? 0) - (b.declarations?.[0]?.pos ?? 0));
    for (let symbol of exported) {
      if (!/^[A-Z]/.test(symbol.name)) continue;
      if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
      if (!(symbol.flags & ts.SymbolFlags.Value)) continue;
      const decl = symbol.valueDeclaration;
      if (symbol.getJsDocTags(checker).some((t) => t.name === "internal")) continue;
      const signature = checker.getTypeOfSymbolAtLocation(symbol, decl).getCallSignatures()[0];
      if (!signature) continue;

      const props = new Map();
      const param = signature.getParameters()[0];
      if (param) {
        const type = checker.getTypeOfSymbolAtLocation(param, decl);
        const branches = type.isUnion() ? type.types : [type];
        const init = defaults(decl);
        for (const branch of branches)
          for (const prop of checker.getPropertiesOfType(branch)) {
            const from = prop.declarations?.[0];
            const ours = isOurs(from);
            const base = /node_modules\/(@base-ui|sonner)\//.test(from?.getSourceFile().fileName ?? "");
            if ((!ours && !base) || HIDDEN.has(prop.name)) continue;
            if (!ours && (["className", "id"].includes(prop.name) || !prop.getDocumentationComment(checker).length)) continue;
            const tags = prop.getJsDocTags(checker);
            const known = props.get(prop.name);
            const optional = Boolean(prop.flags & ts.SymbolFlags.Optional);
            const entry = {
              name: prop.name.replace(/^"|"$/g, ""),
              type: typeText(prop, decl),
              ...(optional ? {} : { required: true }),
              ...((init[prop.name] ?? text(tags.find((t) => t.name === "default")?.text ?? []))
                ? { default: init[prop.name] ?? text(tags.find((t) => t.name === "default").text) }
                : {}),
              description: text(prop.getDocumentationComment(checker)),
              ...(ours ? {} : { inherited: true }),
            };
            if (entry.type === "undefined") continue;
            // A prop of only one branch of a union is optional in the table.
            if (known) {
              if (!entry.required) delete known.required;
              if (!known.description) known.description = entry.description;
            } else props.set(prop.name, entry);
          }
        if (type.isUnion())
          for (const [name, entry] of props)
            if (!branches.every((b) => checker.getPropertyOfType(b, name))) delete entry.required;
      }
      const list = [...props.values()];
      components[symbol.name] = {
        file: file.replace(/\.tsx$/, ""),
        description: text(symbol.getDocumentationComment(checker)),
        props: [...list.filter((p) => !p.inherited), ...list.filter((p) => p.inherited)],
      };
    }
  }
  return components;
}

/** Our own comments must exist: they are the documentation. */
export function undocumented(components) {
  return Object.entries(components).flatMap(([name, c]) => [
    ...(c.description ? [] : [name]),
    ...c.props.filter((p) => !p.inherited && !p.description && !["className", "children"].includes(p.name)).map((p) => `${name}.${p.name}`),
  ]);
}

const json = (components) => `${JSON.stringify(components, null, 1)}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const components = readProps();
  const missing = undocumented(components);
  if (missing.length) console.error(`No TSDoc on:\n  ${missing.join("\n  ")}`);
  const next = json(components);
  if (process.argv.includes("--check")) {
    if (next !== readFileSync(out, "utf8")) {
      console.error("props.json is stale: run node scripts/props.mjs");
      process.exitCode = 1;
    }
  } else {
    writeFileSync(out, next);
    console.log(`${Object.keys(components).length} components`);
  }
  if (missing.length) process.exitCode = 1;
}
