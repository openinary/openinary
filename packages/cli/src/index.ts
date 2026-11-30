import { Command } from "commander";
import { buildCreateCommand } from "./commands/create.js";
import { runProgram } from "./program.js";

runProgram(
  new Command().name("openinary").description("Manage a self-hosted Openinary instance"),
  "Project directory",
  [buildCreateCommand()],
);
