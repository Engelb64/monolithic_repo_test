import fs from "fs";
import _ from "lodash";
import { afterAll, describe, expect } from "vitest";

import PDFtoText from "../lib/ocr-clients/PDFtoText";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

describe("PDF to Text Tests", () => {
  beforeEach((context) => setup(context, { withDynamo: false }));
  afterAll(teardown);

  it("should parse a PDF", async ({ ctx }) => {
    //Load the image from the file system.
    const fileName = "testReceipt.pdf";
    const buffer = fs.readFileSync(`${__dirname}/${fileName}`);

    const client = new PDFtoText();
    const results = await client.upload(buffer, ctx);
    expect(results).to.exist;
    expect(results.receiptData).to.exist;
    expect(results.receiptData?.rawData).to.exist;
    expect(_.includes(results.receiptData?.rawData, "no_reply@example.com")).to.be.true;
  });

  // PDFwithImageOnly.pdf is not present in the repo, so we skip this test.
  it("should parse a PDF with only an embedded image", { skip: true }, async ({ ctx }) => {
    //Load the image from the file system.
    const fileName = "PDFwithImageOnly.pdf";
    const buffer = fs.readFileSync(`${__dirname}/${fileName}`);

    const client = new PDFtoText();
    const results = await client.upload(buffer, ctx);

    console.log(JSON.stringify(results, null, 4));

    expect(results).to.exist;
    expect(results.receiptData).to.exist;
    expect(results.receiptData?.rawData).to.exist;
    expect(_.includes(results.receiptData?.rawData, "no_reply@example.com")).to.be.true;
  });
});
