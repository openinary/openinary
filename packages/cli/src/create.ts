import { Command } from "commander";
import { addCreateOptions, runCreate } from "./commands/create.js";
import { runProgram } from "./program.js";

runProgram(
  addCreateOptions(new Command())
    .name("create-openinary")
    .action(async (dir: string | undefined, opts) => {
      await runCreate(dir, opts);
    }),
  "Directory to scaffold into",
);
