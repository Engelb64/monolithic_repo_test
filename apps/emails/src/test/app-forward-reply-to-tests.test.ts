import fs from "fs";
import { describe, expect, vi } from "vitest";

import * as helpers from "../service/helpers";
import { ReplyTo, type ParsedEmail } from "../service/ReplyTo";
import { beforeEach, it, setup } from "./setup-unit-tests";
import {
  FakeS3WithInvalidEmail,
  rawReplyEmailFileName,
  rawReplyEmailFileWithInvalidToAddress,
  replyEmailEvent,
  smtpDontForward,
  smtpForwardingEnabled,
} from "./utils";

describe("Forward ReplyTo", () => {
  beforeEach(setup);

  it("should recognize support email", () => {
    let recognized = ReplyTo.isSupportEmailAddress({
      name: "your friend",
      address: "support@app.getcenter.com",
    });
    expect(recognized).to.equal(true);

    recognized = ReplyTo.isSupportEmailAddress({
      name: "not your friend",
      address: "support@whitehouse.gov",
    });
    expect(recognized).to.equal(false);
  });

  it("should parse forwarded email", async ({ getCtx }) => {
    const parsedEmail: ParsedEmail = await ReplyTo.parseRawMail(
      getCtx(),
      fs.createReadStream(rawReplyEmailFileName),
    );

    expect(parsedEmail).to.exist;
    expect(parsedEmail.from.address).to.equal("decaf.cow@gmail.com");
    expect(parsedEmail.to[0]?.address).to.equal("support@app.getcenter.com.domain");
  });

  it("should ignore SNS event when configured", async ({ getCtx }) => {
    const ctx = getCtx({
      smtp: smtpDontForward,
    });

    const apiResponse = await ReplyTo.handleReplyToMessage(ctx, replyEmailEvent);
    expect(apiResponse.statusCode).to.equal(204); // ignored
  });

  it("should handle SNS event", async ({ getCtx }) => {
    const ctx = getCtx({
      smtp: smtpForwardingEnabled,
    });

    const apiResponse = await ReplyTo.handleReplyToMessage(ctx, replyEmailEvent);
    expect(apiResponse.statusCode).to.equal(202);
  });

  it("should handle SNS event and get valid address for reply from invalid email", async ({
    getCtx,
  }) => {
    let email: any;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: (e) => {
        email = e;
        return Promise.resolve({ messageId: "random" });
      },
    });

    const ctx = getCtx(
      {
        smtp: smtpForwardingEnabled,
      },
      {
        // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
        S3: FakeS3WithInvalidEmail,
      },
    );

    const invalidEmail = "support@app.getcenter.com.invalid@";
    const validEmail = "support@app.getcenter.com.invalid";

    const parsedEmail: ParsedEmail = await ReplyTo.parseRawMail(
      ctx,
      fs.createReadStream(rawReplyEmailFileWithInvalidToAddress),
    );
    // invalid email
    expect(parsedEmail.to[0]?.address).to.equal(invalidEmail);

    const apiResponse = await ReplyTo.handleReplyToMessage(ctx, replyEmailEvent);

    expect(apiResponse.statusCode).to.equal(202);
    expect(email.from).to.equal(validEmail);
  });
});
