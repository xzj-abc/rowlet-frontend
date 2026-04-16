import { Command } from "commander";
import { runInit } from "./cli/init.js";
import { runRun } from "./cli/run.js";
import { runDoctor } from "./cli/doctor.js";

async function main(): Promise<void> {
  const program = new Command();
  program.name("autotest").description("Frontend AutoTest CLI");

  program
    .command("init")
    .description("Generate .autotest.yml template in current project root")
    .action(async () => {
      await runInit(process.cwd());
    });

  program
    .command("run")
    .description("Run autotest task in current project root")
    .option("--ui", "Enable local UI dashboard", false)
    .option("--ui-port <port>", "Dashboard port", "4310")
    .action(async (opts: { ui: boolean; uiPort: string }) => {
      await runRun(process.cwd(), opts.ui, Number(opts.uiPort));
    });

  program
    .command("doctor")
    .description("Validate local environment and config")
    .action(async () => {
      await runDoctor(process.cwd());
    });

  await program.parseAsync(process.argv);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[autotest] ${message}`);
  process.exit(1);
});

