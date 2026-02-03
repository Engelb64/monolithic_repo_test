import { PassThrough, Readable } from "stream";
import generate from "csv-generate";
import { beforeEach, describe, expect, it } from "vitest";

import {
  createCSVParser,
  createTransformToErrorFile,
  startCSVImportToCSVErrorFilePipeline,
} from "..";

function makeHeaderRow(headers: string[]) {
  return `\ufeff${headers.join(",")}\n`;
}

async function readBinaryStreamIntoString(stream: Readable) {
  let output = Buffer.alloc(0);

  for await (const chunk of stream) {
    output = Buffer.concat([output, chunk]);
  }
  return output.toString("utf-8");
}

describe("cid-import-csv", () => {
  describe("startCSVImportToCSVErrorFilePipeline", () => {
    const csvFileBuffer = Buffer.from(
      `
			firstName,lastName,delegateTo,delegateTo,delegateTo
			Steve,Rogers,delegate1,delegate2,delegate3
			Tony,Stark,delegate1,delegate2,delegate3
			`,
    );

    it("should have an error csv file without records (stream output) when there are no errors returned by the processor", async () => {
      const outputStream = new PassThrough();
      const processor = async (record) => null;
      await startCSVImportToCSVErrorFilePipeline(
        Readable.from(csvFileBuffer, { objectMode: false }),
        outputStream,
        // @ts-expect-error this needs to be looked at
        processor,
      );

      const errorFileContents = await readBinaryStreamIntoString(outputStream);
      expect(errorFileContents).to.equal("firstName,lastName,delegateTo,delegateTo,delegateTo\n");
    });

    it("should have an error file containing errored rows with error descriptions", async () => {
      const outputStream = new PassThrough();
      const processor = async (record) =>
        record.firstName === "Tony" ? ["dead", "too cool"] : null;
      startCSVImportToCSVErrorFilePipeline(
        Readable.from(csvFileBuffer, { objectMode: false }),
        outputStream,
        // @ts-expect-error this needs to be looked at
        processor,
      );
      const errorFileContents = await readBinaryStreamIntoString(outputStream);
      expect(errorFileContents).to.equal(
        "firstName,lastName,delegateTo,delegateTo,delegateTo\nTony,Stark,delegate1,delegate2,delegate3,dead,too cool\n",
      );
    });

    it("should have an error file containing all rows when given passThroughAllRecords option", async () => {
      const outputStream = new PassThrough();
      const processor = async (record) =>
        record.firstName === "Tony" ? ["dead", "too cool"] : null;
      startCSVImportToCSVErrorFilePipeline(
        Readable.from(csvFileBuffer, { objectMode: false }),
        outputStream,
        // @ts-expect-error this needs to be looked at
        processor,
        { passThroughAllRecords: true },
      );
      const errorFileContents = await readBinaryStreamIntoString(outputStream);
      expect(errorFileContents).to.equal(
        [
          "firstName,lastName,delegateTo,delegateTo,delegateTo\n",
          "Steve,Rogers,delegate1,delegate2,delegate3\n",
          "Tony,Stark,delegate1,delegate2,delegate3,dead,too cool\n",
        ].join(""),
      );
    });
  });

  describe("createCSVParser", () => {
    it("should parse basic CSV", async () => {
      const headers = ["firstName", "lastName", "delegateTo", "delegateTo", "delegateTo"];
      const rowsNumber = 10;
      const dataRowsStream = generate({
        columns: headers.length,
        length: rowsNumber,
      });

      const csvReadStream = new PassThrough();
      csvReadStream.write(makeHeaderRow(headers));
      dataRowsStream.pipe(csvReadStream);

      const parsedCSVStream = csvReadStream.pipe(createCSVParser());

      const keys = ["firstName", "lastName", "delegateTo"];
      let count = 0;
      for await (const { record, raw } of parsedCSVStream) {
        expect(raw).to.be.a("string");
        expect(record).to.be.an("object").that.has.all.keys(keys);
        expect(record.delegateTo).to.have.lengthOf(3);
        count += 1;
      }
      expect(count).to.equal(rowsNumber);
    });

    it("should pass headers to transformHeaders function and apply tranformation", async () => {
      const csvReadStream = new PassThrough();
      const headers = ["hEadEr1", "Header2"];
      const row = ["data1", "data2"];
      csvReadStream.end([headers.join(","), row.join(",")].join("\n"));

      const toLower = (header) => header.toLowerCase();
      const parsedCSVStream = csvReadStream.pipe(
        createCSVParser((headers) => headers.map(toLower)),
      );

      const lowerCasedHeaders = headers.map(toLower);

      for await (const { record } of parsedCSVStream) {
        expect(record)
          .to.be.an("object")
          .that.has.all.keys(lowerCasedHeaders)
          .and.that.does.not.have.any.keys(headers);
      }
    });
  });

  describe("createTransformToErrorFile", () => {
    let inputStream = null;

    beforeEach(() => {
      // @ts-expect-error this needs to be looked at
      inputStream = Readable.from([
        { raw: "data1", record: { data: "data1" } },
        { raw: "data2", record: { data: "data2" } },
      ]);
    });

    it("should output nothing when there are no errors", async () => {
      // @ts-expect-error this needs to be looked at
      const readable = inputStream.pipe(
        // @ts-expect-error this needs to be looked at
        createTransformToErrorFile((record) => {
          return Promise.resolve(null);
        }),
      );

      const output = await readBinaryStreamIntoString(readable);

      expect(output).to.equal("");
    });

    it("should process data sequentially and output rows with errors", async () => {
      // @ts-expect-error this needs to be looked at
      const readable = inputStream.pipe(
        createTransformToErrorFile((record) => {
          if (record.data === "data1") {
            return new Promise((resolve, reject) => {
              setTimeout(() => resolve(["err1"]), 100);
            });
          }

          return Promise.resolve(["err2"]);
        }),
      );

      const output = await readBinaryStreamIntoString(readable);

      expect(output).to.equal("data1,err1\ndata2,err2\n");
    });
  });
});
