import { describe, expect, it } from "vitest";

import { CIDError } from "../classes/Errors";

describe("Errors", function () {
  it("CIDError supports circular details", function () {
    const circular: Record<string, any> = { test: "test", ref: null };
    circular.ref = circular;
    const err = new CIDError("test error", { details: { circular } });
    expect(err.details?.circular?.ref).to.equal("[Circular ~.circular]");
  });
  it("CIDError exposes causes's statusCode", function () {
    const err = CIDError.fromError({ message: "test", statusCode: 500 });
    expect(err.statusCode).to.equal(500);
  });
  it("CIDError has undefined statusCode if cause does not have statusCode", function () {
    const err = CIDError.fromError(new Error("test"));
    expect(err.statusCode).to.be.undefined;
  });
});
