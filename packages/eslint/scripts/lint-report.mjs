import fs from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { globby } from "globby";

// Get the directory path of the current module
const currentModulePath = fileURLToPath(import.meta.url);
const scriptDirectory = dirname(currentModulePath);

// Navigate to monorepo root
const monorepoRoot = join(scriptDirectory, "..", "..", "..");

// Change current working directory to be MR root
process.chdir(monorepoRoot);

const reportPaths = await globby(["**/eslint-report.json", "!**/node_modules/**"]);

const combinedReport = [];

reportPaths.forEach((filename) => {
  const report = JSON.parse(fs.readFileSync(filename, "utf8"));
  combinedReport.push(...report);
});

// // Write the combined report to a file
fs.writeFileSync("eslint-combined-report.json", JSON.stringify(combinedReport, null, 2));
