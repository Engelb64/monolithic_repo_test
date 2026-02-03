import { pipeline, Transform, Writable, type Readable } from "stream";
import parse from "csv-parse";
import removeBOM from "remove-bom-stream";

export const CSV_PARSE_OPTIONS = {
  bom: true,
  trim: true,
  skip_empty_lines: true,
  relax: true,
  relaxColumnCount: true,
  delimiter: ",",
  raw: true,
};

// eslint-disable-next-line max-params
export async function startCSVImportToCSVErrorFilePipeline(
  csvImportReadStream: Readable,
  csvErrorFileWriteStream: Writable,
  processor: (record: any, raw?: string) => Promise<string[]>,
  options: {
    passThroughAllRecords?: boolean;
    transformHeaders?: (headers: string[]) => string[];
    transformRaw?: (raw: string, record?: any) => string;
    transformRecord?: (record) => any;
  } = {},
  additionalParams?: parse.Options,
): Promise<void> {
  const transformHeadersAndPassThemThrough = (headers: string[]) => {
    const { transformHeaders } = options;
    const newHeaders = transformHeaders ? transformHeaders(headers) : headers;
    csvErrorFileWriteStream.write(newHeaders.join(",") + "\n");
    return newHeaders;
  };

  await new Promise<void>((resolve, reject) => {
    pipeline(
      csvImportReadStream,
      removeBOM(),
      createCSVParser(
        transformHeadersAndPassThemThrough,
        options.transformRecord,
        additionalParams,
      ),
      createTransformToErrorFile(processor, options.passThroughAllRecords, options.transformRaw),
      csvErrorFileWriteStream,
      (error) => {
        if (error) {
          return reject(error);
        }
        resolve();
      },
    );
  });
}

export function createCSVParser(
  transformHeaders?: (headers: string[]) => string[],
  transformRecord?: (record: any) => any,
  additionalParams: parse.Options = {},
): Transform {
  return parse({
    ...CSV_PARSE_OPTIONS,
    ...additionalParams,
    columns: (record) => {
      if (transformHeaders) {
        return transformHeaders(record);
      }
      return record;
    },
    columns_duplicates_to_array: true,
    on_record: ({ record, ...data }) => ({
      ...data,
      record: transformRecord?.(record) ?? record,
    }),
  });
}

export function createTransformToErrorFile(
  processChunkAsync: (record: any, raw?: string) => Promise<string[]>,
  passThroughAllRecords = false,
  transformRaw?: (raw: string, record?: any) => string,
): Transform {
  return new Transform({
    readableObjectMode: false,
    writableObjectMode: true,
    async transform(chunk, encoding, callback) {
      const { record } = chunk;
      let { raw } = chunk;
      try {
        const errors: string[] = await processChunkAsync(record, raw);
        if (transformRaw) raw = transformRaw(raw, record);
        if (errors && errors.length > 0) {
          const errorLine = Buffer.from(raw.trim() + "," + errors.join(",") + "\n", "utf8");
          this.push(errorLine);
        } else if (passThroughAllRecords) {
          this.push(Buffer.from(raw.trim() + "\n"), "utf8");
        }
        callback();
      } catch (error) {
        callback(error as Error);
      }
    },
  });
}

// Use as the second argument in startCSVImportToCSVErrorFilePipeline if you don't need a stream for errors
export function createWritableToNull() {
  return new Writable({
    write(chunk, encoding, callback) {
      callback();
    },
  });
}
