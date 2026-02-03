const chalk = require("chalk");
const prompt = require("prompt");

// used to be cid-console.ts
prompt.message = "";
prompt.start();

type inputPromptParams = {
  properties: {
    value: {
      description: string;
      required: boolean;
      default?: string;
      hidden?: boolean;
      replace?: string;
    };
  };
};

export const ask = async function (
  text: any,
  defaultValue?: string | undefined,
  required = false,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const params: inputPromptParams = {
      properties: {
        value: {
          description: text,
          required,
        },
      },
    };

    if (defaultValue) params.properties.value.default = defaultValue;

    prompt.get(params, function (err: any, result: { value: string | PromiseLike<string> }) {
      if (err) reject(err);
      else resolve(result.value);
    });
  });
};

export const askMasked = async function (
  text: any,
  defaultValue?: string | undefined,
  required = false,
) {
  return new Promise((resolve, reject) => {
    const params: inputPromptParams = {
      properties: {
        value: {
          description: text,
          hidden: true,
          replace: "*",
          required,
        },
      },
    };

    if (defaultValue) params.properties.value.default = defaultValue;

    prompt.get(params, function (err: any, result: { value: unknown }) {
      if (err) reject(err);
      else resolve(result.value);
    });
  });
};

export const error = function (text: any, meta: any) {
  log(text, meta, chalk.red);
};

export const info = function (text: string | Uint8Array, meta: any, newline = true) {
  if (newline) log(text, meta, () => {});
  else process.stdout.write(text);
};

export const warn = function (text: any, meta: any) {
  log(text, meta, chalk.yellow);
};

function log(text: any, meta: any, chalkFunction: { (): void; (arg0: string): any }) {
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
