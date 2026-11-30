import type { Command } from "commander";
import { buildRestartCommand } from "./commands/restart.js";
import { buildResetCommand } from "./commands/reset.js";
import { buildStartCommand } from "./commands/start.js";
import { buildStopCommand } from "./commands/stop.js";
import { buildUpgradeCommand } from "./commands/upgrade.js";
import { renderBanner } from "./utils/banner.js";
import { reportError } from "./utils/errors.js";
import { getCliVersion } from "./utils/pkg.js";
import { setYesMode } from "./utils/prompts.js";
import { suppressJsonModuleWarning } from "./utils/warnings.js";

/**
 * What `openinary` and `create-openinary` share: the global options, the
 * banner and the project commands, so `npx create-openinary start` works
 * without a global install. `first` are added before the shared commands.
 */
export function runProgram(program: Command, cwdHelp: string, first: Command[] = []): void {
  suppressJsonModuleWarning();
  const version = getCliVersion(import.meta.url);
  program
    .version(version)
    .option("--cwd <dir>", cwdHelp, process.cwd())
    .option("-y, --yes", "Skip prompts and accept defaults", false)
    .option("--verbose", "Verbose output", false)
    .hook("preAction", (thisCommand) => {
      setYesMode(Boolean(thisCommand.opts().yes));
    })
    .addHelpText("before", () => renderBanner(version));

  for (const command of [
    ...first,
    buildStartCommand(),
    buildStopCommand(),
    buildRestartCommand(),
    buildUpgradeCommand(),
    buildResetCommand(),
  ]) {
    program.addCommand(command);
  }

  program.parseAsync(process.argv).catch(reportError);
}
