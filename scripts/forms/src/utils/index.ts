import { exec } from "child_process";
import * as fs from "fs";

import path = require("path");

const filePath = path.join(__dirname, "../../../../scripts/forms/output");

export const fileLogger = (name: string, type = "txt"): FileLogger => {
  if (!fs.existsSync(filePath)) {
    fs.mkdirSync(filePath);
  }
  const now = new Date().toISOString();
  const fileName = path.join(
    filePath,
    `${now.replace(/:/g, "-")}--${name.replace(/:/g, "-")}.${type}`,
  );

  return {
    infoLog: (text: string): void => {
      console.info(`Info: ${text} \n`);
      fs.appendFileSync(fileName, `Info: ${text} \n`);
    },
    successLog: (text: string): void => {
      console.log(`Success: ${text} \n`);
      fs.appendFileSync(fileName, `${text} \n`);
    },
    errorLog: (text: string): void => {
      console.error(`Error: ${text} \n`);
      fs.appendFileSync(fileName, `Error: ${text} \n`);
    },
    log: (text: string): void => {
      console.log(text);
    },
  };
};

export type FileLogger = {
  errorLog: (text: string) => void;
  infoLog: (text: string) => void;
  log: (text: string) => void;
  successLog: (text: string) => void;
};

export type MigrationParams = {
  env: string;
  loggerFileName: string;
  orgIds: string[];
  region: string;
};

export const sh = async (cmd) => {
  return new Promise(function (resolve, reject) {
    exec(cmd, (err, stdout, stderr) => {
      if (err) {
        reject(err);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
};

export const groupBy = (data: object[], groupByStr: string): object => {
  return data.reduce((acc, obj) => {
    const key = obj[groupByStr];
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(obj);
    return acc;
  }, {});
};
