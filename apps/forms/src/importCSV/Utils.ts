import { promisify } from "util";
import parse from "csv-parse";
import { decode, encode } from "iconv-lite";

import { ApiResponse, type IContext } from "@core/common";

import { getBucketName } from "../utils";

const _parser = promisify(parse);
export class Utils {
  static async getParsedData(ctx: IContext, fileData: any, additionalParams: any = {}) {
    const { retryCount, ...rest } = additionalParams;
    try {
      // @ts-expect-error TS2554
      return await _parser(encode(decode(fileData.Body, "utf8", { stripBOM: true }), "utf8"), {
        trim: true,
        relax: true,
        relax_column_count: true,
        delimiter: ",",
        skip_empty_lines: true,
        ...rest,
      });
    } catch (e) {
      ctx.logger.error("Failed parsing file", { error: e });

      // @ts-expect-error TS2339
      if (e?.code === "CSV_NON_TRIMABLE_CHAR_AFTER_CLOSING_QUOTE" && !retryCount) {
        ctx.logger.warn("Retry attempt to parse file with additional params");
        return await Utils.getParsedData(ctx, fileData, { ...rest, escape: "\\", retryCount: 1 });
      }
      throw ApiResponse.invalidRequest(
        // @ts-expect-error TS2339
        e?.lines
          ? // @ts-expect-error TS2339
            `Invalid item format at line ${e?.lines}`
          : "Invalid parse when importing a file",
      );
    }
  }

  static async getParseData({
    ctx,
    key,
    externalBucket,
    toRow,
  }: {
    ctx: IContext;
    key: string;
    externalBucket?: string;
    toRow?: number;
  }): Promise<string[][] | Error> {
    try {
      const bucket = externalBucket ?? getBucketName(ctx);

      // @ts-expect-error TS18048
      const fileData = await ctx.params.s3UtilsV2.readFile(
        bucket,
        externalBucket ? key : `list-field/${key}`,
      );

      const parserOptions: parse.Options = {};

      if (toRow) {
        parserOptions.to = toRow;
      }

      return await Utils.getParsedData(ctx, fileData, parserOptions);
    } catch (e) {
      ctx.logger.warn("Error parse file from S3", { error: e });
      return new Error("Failed parsing file");
    }
  }
}
