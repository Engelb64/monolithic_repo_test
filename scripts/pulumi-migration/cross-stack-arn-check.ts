import { execSync } from "child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";

type ArnScanConfig = {
  baseDir: string;
  excludedArns: string[];
  excludedServices: string[];
  outputFile: string;
  pulumiPathTemplate: string;
};

let config: ArnScanConfig;

const getAllServices = (dir: string): string[] => {
  return readdirSync(dir).filter((name) => statSync(path.join(dir, name)).isDirectory());
};

const extractArnsFromStack = (pulumiPath: string, stack: string): Set<string> => {
  const arns = new Set<string>();
  execSync(`pulumi stack select ${stack}`, { cwd: pulumiPath });
  const stackExportRaw = execSync("pulumi stack export", { cwd: pulumiPath }).toString();
  const stackExport = JSON.parse(stackExportRaw);
  const resources = stackExport.deployment?.resources || [];

  for (const resource of resources) {
    if (resource.outputs && typeof resource.outputs === "object") {
      for (const value of Object.values(resource.outputs)) {
        if (typeof value === "string" && value.startsWith("arn:")) {
          arns.add(value);
        }
      }
    }
  }

  return arns;
};

const main = () => {
  const inputPath = path.resolve("input", "input.json");
  try {
    config = JSON.parse(readFileSync(inputPath, "utf8"));
  } catch (err) {
    console.error("❌ Error: Failed to load input.json.", err);
    throw new Error("Missing or invalid input.json");
  }

  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });

  writeFileSync(config.outputFile, "Service,Stack,Referenced Stack,ARN\n");

  fileLogger.logger(`🔍 Scanning for cross-stack ARN references in ${config.baseDir}...`);

  const allServices = getAllServices(config.baseDir);
  const servicesToProcess = allServices.filter(
    (service) => !config.excludedServices.includes(service),
  );

  for (const service of servicesToProcess) {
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
      const stacksRaw = execSync("pulumi stack ls --json", { cwd: pulumiPath }).toString();
      const stacks = JSON.parse(stacksRaw).map((s: { name: string }) => s.name);

      const stackArns: Record<string, Set<string>> = {};
      const stackReferences: Record<string, Set<{ arn: string; referencedStack: string }>> = {};

      for (const stack of stacks) {
        fileLogger.logger(`  🔄 Exporting stack: ${stack}`);
        stackArns[stack] = extractArnsFromStack(pulumiPath, stack);
      }

      for (const stack of stacks) {
        stackReferences[stack] = new Set();

        for (const otherStack of stacks) {
          if (stack !== otherStack) {
            for (const arn of stackArns[stack] ?? []) {
              if (stackArns[otherStack]?.has(arn)) {
                stackReferences[stack] ??= new Set();
                // @ts-expect-error TS2532
                stackReferences[stack].add({ referencedStack: otherStack, arn });
              }
            }
          }
        }
      }

      for (const [stack, references] of Object.entries(stackReferences)) {
        for (const { referencedStack, arn } of references) {
          if (!config.excludedArns.includes(arn)) {
            appendFileSync(config.outputFile, `${service},${stack},${referencedStack},${arn}\n`);
          }
        }
      }
    } catch (err) {
      fileLogger.logger(`❌ Error processing ${service}: ${String(err)}`);
    }
  }

  fileLogger.logger(`✅ ARN reference scan completed. Results saved to ${config.outputFile}`);
};

void main();
