#!/usr/bin/env node
// openinary-design-check <file or folder>...: the rules of rules.mjs on every .tsx.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { check } from "./rules.mjs";

const SKIP = new Set(["node_modules", "dist", "build", ".next", ".astro", ".turbo"]);
const walk = (path) =>
  statSync(path).isDirectory()
    ? readdirSync(path).flatMap((name) => (SKIP.has(name) ? [] : walk(join(path, name))))
    : /\.(t|j)sx$/.test(path)
      ? [path]
      : [];

const roots = process.argv.slice(2);
if (!roots.length) {
  console.error("Usage: openinary-design-check <file or folder>...");
  process.exit(2);
}

let problems = 0;
const files = roots.flatMap(walk);
for (const file of files)
  for (const { line, rule, message } of check(readFileSync(file, "utf8"), file)) {
    problems++;
    console.log(`${relative(process.cwd(), file)}:${line}  ${rule}\n  ${message}`);
  }
console.log(problems ? `\n${problems} problem${problems > 1 ? "s" : ""}` : `${files.length} files, no problem`);
process.exitCode = problems ? 1 : 0;
