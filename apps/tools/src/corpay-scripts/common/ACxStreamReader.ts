import * as readline from "readline";
import { PassThrough, type Readable } from "stream";

import type { IACxRecordBase } from "@core/comdata";

import { descriptor } from "./ACxRecordDescriptors";

export class ACxStreamReader {
  private static lineByLine = (input) => {
    const output = new PassThrough({ objectMode: true });
    const rl = readline.createInterface(input);
    rl.on("line", (line) => {
      output.write(line);
    });

    return output;
  };

  public static async parse(
    stream: Readable,
    cb: (err: any, line: IACxRecordBase) => Promise<void>,
  ): Promise<void> {
    const passThrough = ACxStreamReader.lineByLine(stream);
    for await (const line of passThrough) {
      stream.pause();
      let offset = 4;
      const type: string = line.slice(0, offset);

      const record = descriptor[type];
      if (record) {
        const entry: IACxRecordBase = {
          RecordIdentifier: type,
          TransactionIdentifier: Number(record.TransactionIdentifier),
        };

        const { fields } = record;
        const end = fields.length - 1;
        for (let i = 1; i <= end; i++) {
          const field = fields[i] as {
            length: number;
            name: string;
            offset?: number;
            type?: string;
          };
          const nextOffset: number = offset + field.length;
          if (field.name) {
            const value: string = (
              i < end ? line.slice(offset, nextOffset) : line.slice(offset)
            ).trim();
            if (value.length > 0) {
              if (field.type) {
                if (field.type == "YYMMDD") {
                  if (Number(value) !== 0) {
                    entry[field.name] = `20${value.slice(0, 2)}-${value.slice(2, 4)}-${value.slice(
                      4,
                      6,
                    )}`;
                  }
                } else if (field.type == "HHMMSS") {
                  entry[field.name] = `${value.slice(0, 2)}:${value.slice(2, 4)}:${value.slice(
                    4,
                    6,
                  )}`;
                } else if (field.type === "HHMMx") {
                  if (value.length === 5) {
                    const h = value.slice(0, 2);
                    const m = value.slice(2, 4);
                    entry[field.name] = `${h}:${m}:00`;
                  }
                } else if (field.type.startsWith("N")) {
                  const count = Number.parseInt(field.type.slice(1));
                  if (count == field.length) {
                    entry[field.name] = Number.parseInt(value);
                  } else {
                    const digits = count > 0 ? Number.parseInt(value.slice(0, count)) : 0;
                    entry[field.name] = `${digits}.${value.slice(count - field.length)}`;
                  }
                } else if (field.type == "L0") {
                  entry[field.name] = value.replace(/^0+/, "");
                }
              } else {
                entry[field.name] = value;
              }
            }
          }

          offset = nextOffset;
        }

        await cb(null, entry);
        stream.resume();
      }
    }

    // @ts-expect-error TS2345
    await cb(null, null);
  }
}
