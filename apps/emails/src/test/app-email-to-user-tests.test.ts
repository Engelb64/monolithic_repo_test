import _ from "lodash";
import { describe, expect, vi } from "vitest";

import { notificationRecipientKeys } from "@core/center-sdk";
import { ApiResponse, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import * as helpers from "../service/helpers";
import { isTestEmail } from "../service/helpers";
import { beforeEach, it, setup } from "./setup-unit-tests";
import { domainsToIgnore, link, smtp, testTemplate, testUser, user } from "./utils";

describe("EmailToUser service", () => {
  beforeEach(setup);

  it("should recognize test domain", async ({ getCtx }) => {
    const testEmails = [
      ...domainsToIgnore,
      "abc@123.domain",
      "im-a-little-teapot@google.com.example.com",
      "ranger.danger@zmail.com",
    ];

    for (const emailAddress of testEmails) {
      const testResult = await isTestEmail(getCtx(), emailAddress);
      expect(testResult).to.be.true;
    }
  });

  it("should recognize non-test domain", async ({ getCtx }) => {
    const realEmails = [
      "bill@microsoft.com",
      "example@example.real.com",
      "decaf.cow+testing123@gmail.com",
      "domain.domain@example.domain.com",
    ];

    for (const emailAddress of realEmails) {
      expect(!(await isTestEmail(getCtx(), emailAddress))).to.be.true;
    }
  });

  it("should send welcome email", { skip: true }, async ({ getCtx }) => {
    let email: any;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: (e) => {
        email = e;
        return Promise.resolve({ messageId: "welcome1" });
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/welcomeemail/private",
      getCtx(),
    );
    request.body = {
      user: _.pick(user, notificationRecipientKeys),
      link,
    };

    const response = await request.send();

    expect(response.body.messageID).to.equal("welcome1");
    expect(email.to).to.equal(`${user.firstName} ${user.lastName} <${user.emailAddress}>`);
    expect(email.from).to.equal(`${smtp.serviceName} <${smtp.fromEmailAddress}>`);
    expect(email.headers["reply-to"]).to.equal("support@getcenter.com");
    expect(email.subject).to.equal("Your New CenterCard is Here - Get Started");
    expect(email.text).to.equal("Your New CenterCard is Here - Get Started");
  });

  it("should send welcome email from list", { skip: true }, async ({ getCtx }) => {
    let email: any;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: (e) => {
        email = e;
        return Promise.resolve({ messageId: "welcome1" });
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/welcomeemaillist/private",
      getCtx(),
    );

    request.body = [
      {
        user: _.pick(user, notificationRecipientKeys),
        link,
      },
    ];

    const response = await request.send();
    expect(response.body[0].messageID).to.equal("welcome1");
    expect(response.statusCode).to.equal(200);
    expect(email.to).to.equal(`${user.firstName} ${user.lastName} <${user.emailAddress}>`);
    expect(email.from).to.equal(`${smtp.serviceName} <${smtp.fromEmailAddress}>`);
    expect(email.headers["reply-to"]).to.equal("support@getcenter.com");
    expect(email.subject).to.equal("Your New CenterCard is Here - Get Started");
    expect(email.text).to.equal("Your New CenterCard is Here - Get Started");
  });

  it("should send password reset email to the user", async ({ getCtx }) => {
    let email: any;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: (e) => {
        email = e;
        return Promise.resolve({ messageId: "reset1" });
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/passwordresetemail/private",
      getCtx(),
    );

    request.body = {
      user: _.pick(user, notificationRecipientKeys),
      link,
    };
    const response = await request.send();
    Expect.exists(response?.body);

    expect(response.body).to.include({ messageId: "reset1" });
    expect(email.to).to.equal(`${user.firstName} ${user.lastName} <${user.emailAddress}>`);
    expect(email.from).to.equal(`${smtp.serviceName} <${smtp.fromEmailAddress}>`);
    expect(email.headers["reply-to"]).to.equal("support@getcenter.com");
    expect(email.subject).to.equal("Password Reset Link");
    expect(email.text).to.equal(
      "Here is the link you requested to access your new CenterCard account. Click it to sign in to the CenterCard mobile app, where you'll be prompted to create a new password.",
    );
    expect(email.html).to.have.string(`{{name}}/{{loginid}}/${link}`);
  });

  it("should send password change email to the user", async ({ getCtx }) => {
    let email: any;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: (e) => {
        email = e;
        return Promise.resolve({ messageId: "change1" });
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/passwordchangeemail/private",
      getCtx(),
    );

    request.body = {
      user: _.pick(user, notificationRecipientKeys),
    };
    const response = await request.send();

    expect(response.body.messageID).to.equal("change1");
    expect(email.to).to.equal(`${user.firstName} ${user.lastName} <${user.emailAddress}>`);
    expect(email.from).to.equal(`${smtp.serviceName} <${smtp.fromEmailAddress}>`);
    expect(email.headers["reply-to"]).to.equal("support@getcenter.com");
    expect(email.subject).to.equal("CenterCard Account Notification");
    expect(email.text).to.equal("Your CenterCard account password was recently changed.");
    expect(email.html).to.equal(
      `${user.firstName}/${user.loginID}/{{ raw link }}/{{test_field_one}}/{{test_field_two}}`,
    );
  });

  it("should send receipt forwarding email to the user", async ({ getCtx }) => {
    let email: any;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: (e) => {
        email = e;
        return Promise.resolve({ messageId: "receipt1" });
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/receiptemail/private",
      getCtx(),
    );

    request.body = {
      user: _.pick(user, notificationRecipientKeys),
      emailSubject: "emailSubject",
    };
    const response = await request.send();

    expect(response.body.messageID).to.equal("receipt1");
    expect(email.to).to.equal(`${user.firstName} ${user.lastName} <${user.emailAddress}>`);
    expect(email.from).to.equal(`${smtp.serviceName} <${smtp.fromEmailAddress}>`);
    expect(email.headers["reply-to"]).to.equal("support@getcenter.com");
    expect(email.subject).to.equal("Receipt Forwarding Notification");
    expect(email.text).to.equal("We were unable to forward the emailed receipts to the recipient.");
  });

  it("should template email to the user", async ({ getCtx }) => {
    const cc = ["test@example.com", "test2@example.com"];
    const fields = {
      name: user.firstName,
      test_field_one: "TFO",
      test_field_two: "TFT",
      subject_field: "SF",
    };

    let email: any;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: (e) => {
        email = e;
        return Promise.resolve({ messageId: "tpl1" });
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/sendtemplate/private",
      getCtx(),
    );
    request.body = {
      user: _.pick(user, notificationRecipientKeys),
      fields,
      template: testTemplate,
      cc,
    };
    const response = await request.send();

    expect(response.body.messageID).to.equal("tpl1");
    expect(email.to).to.equal(`${user.firstName} ${user.lastName} <${user.emailAddress}>`);
    expect(email.from).to.equal(`${smtp.serviceName} <${smtp.fromEmailAddress}>`);
    expect(email.headers["reply-to"]).to.equal("support@getcenter.com");
    expect(email.subject).to.equal("Test subject SF");
    expect(email.text).to.equal(`${user.firstName}-${user.loginID}-CONTENT-TFO-TFT`);
    expect(email.cc).to.equal("test@example.com, test2@example.com");
    expect(email.bcc).to.equal("support@getcenter.com");
    expect(email.html).to.equal(`${user.firstName}/${user.loginID}/{{ raw link }}/TFO/TFT`);
  });

  it("should not send email to test user", async ({ getCtx }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => {
        return Promise.reject(new Error("quack!"));
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/sendtemplate/private",
      getCtx(),
    );
    request.body = {
      user: testUser,
      fields: {},
      template: testTemplate,
    };
    const response = await request.send();

    expect(response.body.messageID).to.equal("skipped-test-address");
  });

  it("should not send email to undeliverable user", async ({ getCtx }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => {
        return Promise.reject(new Error("quack!"));
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/sendtemplate/private",
      getCtx(),
    );
    request.body = {
      user: { ...user, emailStatus: "undeliverable" },
      fields: {},
      template: testTemplate,
    };
    const response = await request.send();

    expect(response.statusCode).to.equal(204);
  });

  it("should send email to deliverable user", async ({ getCtx }) => {
    let email: any;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: (e) => {
        email = e;
        return Promise.resolve({ messageId: "tpl1" });
      },
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/sendtemplate/private",
      getCtx(),
    );
    request.body = {
      user: { ...user, emailStatus: "deliverable" },
      fields: {},
      template: testTemplate,
    };
    const response = await request.send();

    expect(response.body.messageID).to.equal("tpl1");
    expect(email.to).to.equal(`${user.firstName} ${user.lastName} <${user.emailAddress}>`);
    expect(email.from).to.equal(`${smtp.serviceName} <${smtp.fromEmailAddress}>`);
    expect(email.headers["reply-to"]).to.equal("support@getcenter.com");
    expect(email.subject).to.equal("Test subject SF");
    expect(email.text).to.equal(`${user.firstName}-${user.loginID}-CONTENT-TFO-TFT`);
    expect(email.html).to.equal(`${user.firstName}/${user.loginID}/{{ raw link }}/TFO/TFT`);
  });

  it("should not send customer support email without userEmail", async ({ getCtx }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/customersupport/sendmail",
      getCtx(),
    );
    request.body = {
      subject: "Test",
      recipientEmail: "email@example.com",
      htmlBody: "<div><h2>Test</h2></div>",
    };
    try {
      await request.send();
    } catch (err) {
      // @ts-expect-error TS18046
      expect(err.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(err.body).to.equal(ApiResponse.invalidParameter("userEmail").body);
    }
  });

  it("should not send customer support email invalid userEmail", async ({ getCtx }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/customersupport/sendmail",
      getCtx(),
    );
    request.body = {
      subject: "Test",
      recipientEmail: "email@example.com",
      htmlBody: "<div><h2>Test</h2></div>",
    };
    try {
      await request.send();
    } catch (err) {
      // @ts-expect-error TS18046
      expect(err.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(err.body).to.equal(ApiResponse.invalidParameter("userEmail").body);
    }
  });

  it("should not send customer support email invalid subject", async ({ getCtx }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const ctx = getCtx();

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/customersupport/sendmail",
      ctx,
    );

    request.body = {
      userEmail: ctx.user.emailAddress,
      recipientEmail: "email@example.com",
      htmlBody: "<div><h2>Test</h2></div>",
    };
    try {
      await request.send();
    } catch (err) {
      // @ts-expect-error TS18046
      expect(err.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(err.body).to.equal(ApiResponse.invalidParameter("subject").body);
    }
  });

  it("should send customer support email", async ({ getCtx }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const ctx = getCtx();

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/customersupport/sendmail",
      ctx,
    );

    request.body = {
      subject: "Test",
      userEmail: ctx.user.emailAddress,
      recipientEmail: "email@example.com",
      htmlBody: "<div><h2>Test</h2></div>",
    };

    const response = await request.send();
    expect(response.statusCode).to.equal(204);
  });

  it("should send customer support email case sensitive", async ({ getCtx }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const ctx = getCtx();

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/customersupport/sendmail",
      ctx,
    );
    request.body = {
      subject: "Test",
      userEmail: ctx.user.emailAddress,
      recipientEmail: "Email@Example.com",
      htmlBody: "<div><h2>Test</h2></div>",
    };

    const response = await request.send();
    expect(response.statusCode).to.equal(204);
  });

  it("should retry 3 times", { timeout: 3000 }, async ({ getCtx }) => {
    let retries = 0;
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => {
        retries++;

        return Promise.reject(new Error(`not this time ${retries}`));
      },
    });

    try {
      const request = Utils.getLambdaServiceRequest(
        "emails",
        3,
        0,
        "POST",
        "/v3.0/passwordchangeemail/private",
        getCtx(),
      );
      request.body = {
        user: _.pick(user, notificationRecipientKeys),
      };
      await request.send();
    } catch (err) {
      expect(retries).to.equal(3);
      // @ts-expect-error TS18046
      expect(err.message).to.equal("not this time 3");
    }
  });
});
