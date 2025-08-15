import { execSync, spawnSync } from "child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";

type StackCleanupConfig = {
  backupDir: string;
  backupPrefix: string;
  baseDir: string;
  deleteResources: boolean;
  pulumiPathTemplate: string;
  services: string[];
  stackName: string;
};

const runCommand = (command: string, args: string[], cwd: string) => {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });

  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Command failed: ${command} ${args.join(" ")}`);
};

let config: StackCleanupConfig;

const main = () => {
  const inputPath = path.resolve("input", "input.json");

  try {
    config = JSON.parse(readFileSync(inputPath, "utf8"));
  } catch (err) {
    console.error("❌ Error: Failed to load input.json.", err);
    throw new Error("Missing or invalid input.json");
  }

  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });

  if (!existsSync(config.backupDir)) {
    mkdirSync(config.backupDir, { recursive: true });
  }

  for (const service of config.services) {
    const pulumiPath = path.join(
      config.baseDir,
      config.pulumiPathTemplate.replace("{service}", service),
    );

    if (!existsSync(pulumiPath)) {
      fileLogger.logger(`⏭️ Skipping ${service}: Pulumi path not found.`);
      continue;
    }

    fileLogger.logger(`📦 Processing service: ${service}`);

    try {
      const stacksRaw = spawnSync("pulumi", ["stack", "ls", "--json"], {
        cwd: pulumiPath,
        stdio: "pipe",
      }).stdout.toString();

      const stacks = JSON.parse(stacksRaw).map((s: { name: string }) => s.name);

      if (!stacks.includes(config.stackName)) {
        fileLogger.logger(`  ❌ No '${config.stackName}' stack found for ${service}. Skipping.`);
        continue;
      }

      fileLogger.logger(`  🔄 Working on stack: ${config.stackName}`);

      execSync(`pulumi stack select ${config.stackName}`, { cwd: pulumiPath });

      const stackExport = spawnSync("pulumi", ["stack", "export"], {
        cwd: pulumiPath,
        stdio: "pipe",
        maxBuffer: 1024 * 1024 * 100,
      }).stdout.toString();

      const backupFile = path.join(
        config.backupDir,
        `${config.backupPrefix}-${service}-${config.stackName}.json`,
      );

      writeFileSync(backupFile, stackExport);
      fileLogger.logger(`    ✅ Backup saved: ${backupFile}`);

      if (config.deleteResources) {
        fileLogger.logger(`    🔓 Unprotecting all resources in '${config.stackName}' stack...`);
        runCommand("pulumi", ["state", "unprotect", "--all"], pulumiPath);

        fileLogger.logger(`    ⚠️ Destroying resources in '${config.stackName}' stack...`);
        runCommand("pulumi", ["destroy", "--yes"], pulumiPath);
      }

      fileLogger.logger(`    🗑️  Removing Pulumi stack '${config.stackName}'...`);
      runCommand("pulumi", ["stack", "rm", "--yes"], pulumiPath);

      fileLogger.logger(
        `    ✅ Stack removed: ${config.stackName} (resources ${
          config.deleteResources ? "deleted" : "kept"
        })`,
      );
    } catch (err) {
      fileLogger.logger(`❌ Error processing ${service}: ${String(err)}`);
    }
  }

  fileLogger.logger(
    `✅ All '${config.stackName}' stacks processed. Backups saved in ${config.backupDir}`,
  );
};

void main();
