import { describe, expect, it } from "vitest";

import Utils from "../lib/Utils";

describe("Utils Tests", () => {
  it("should convert 3600 to '36.00'", function () {
    const amount = Utils.penniesToDollars(3600);
    expect(amount).to.equal("36.00");
  });

  it("should parse the image URI", function () {
    const imageURI =
      "https://cid-prod-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e.s3-us-west-2.amazonaws.com/12bd1b78-c3fc-1547f7a2cd4/59823cdf6c/de93bb23-c5fcc08-643c0fc63459/5c1291f-43c9-9d1c-14fd976db7a0.jpg";

    const params = Utils.parseURI(imageURI);
    expect(params.Bucket).to.equal("cid-prod-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e");
    expect(params.Key).to.equal(
      "12bd1b78-c3fc-1547f7a2cd4/59823cdf6c/de93bb23-c5fcc08-643c0fc63459/5c1291f-43c9-9d1c-14fd976db7a0.jpg",
    );
  });

  it("should create destination key with specified orgID and userID", function () {
    const s3FileKey =
      "original/a3bc54de-95d6-4a43-bb01-3420d0e75fff/66452f26708e6b26beff9acb/unexpensed/filename.jpg";

    const expenseID = "mock-expense-id";
    const orgID = "mock-org-id";
    const userID = "mock-user-id";

    const destKey = Utils.getFileDestKey({
      key: s3FileKey,
      expenseID,
      orgID,
      userID,
    });
    expect(destKey).to.equal(`original/${orgID}/${userID}/expensed/${expenseID}/filename.jpg`);
  });
});
