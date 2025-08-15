import * as readline from "node:readline/promises";
import chalk from "chalk";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

export const confirm = async (prompt: string, defaultValue: "y" | "n" = "n"): Promise<boolean> => {
  const answer = (
    (await rl.question(
      `${prompt} [${defaultValue === "y" ? "Y" : "y"}/${defaultValue == "y" ? "n" : "N"}] `,
    )) || defaultValue
  ).toLowerCase();
  return answer === "y" || answer === "yes";
};

export const ask = async function (text: string, defaultValue?: string): Promise<string> {
  return (await rl.question(text)) || defaultValue || "";
};

export const error = function (text: string, meta?: unknown) {
  log(text, meta, chalk.red);
};

export const info = function (text, meta?: unknown, newline = true) {
  if (newline) {
    log(text, meta);
  } else {
    process.stdout.write(text);
  }
};

export const warn = function (text: string, meta?: unknown) {
  log(text, meta, chalk.yellow);
};

function log(text: string, meta?: unknown, chalkFunction?) {
  if (text) {
    if (chalkFunction) console.log(chalkFunction(text));
    else console.log(text);
  } else {
    console.log();
  }

  if (meta) {
    if (chalkFunction) console.log(chalkFunction(JSON.stringify(meta, null, 4)));
    else console.log(JSON.stringify(meta, null, 4));
  }
}
