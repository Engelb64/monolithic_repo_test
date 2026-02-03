import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";

import type { IFieldRecord, ISectionRecord } from "@core/forms/src/Types";

import { inputSchema } from "./schemas";
import type { ScriptInput } from "./types";

export const readInputSetup = (): ScriptInput => {
  let inputJSON: ScriptInput;
  try {
    inputJSON = JSON.parse(readFileSync(path.resolve(__dirname, "../input/input.json"), "utf8"));
    return inputSchema.parse(inputJSON);
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }
};
/**
 * Creates a timestamped backup folder and writes JSON backups synchronously.
 */
export const createBackup = (
  reimbursementField: IFieldRecord,
  mileageSections: ISectionRecord[],
  env: string,
): string => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.resolve(__dirname, `../backup-${env}-${timestamp}`);

  // Create backup directory
  mkdirSync(backupDir, { recursive: true });

  // File paths
  const reimbursementFieldFileName = path.join(backupDir, "reimbursementField.backup.json");
  const mileageSectionsFileName = path.join(backupDir, "mileageSections.backup.json");

  // Write JSON backups
  writeFileSync(reimbursementFieldFileName, JSON.stringify(reimbursementField, null, 2), "utf8");
  writeFileSync(mileageSectionsFileName, JSON.stringify(mileageSections, null, 2), "utf8");
  return backupDir;
};
