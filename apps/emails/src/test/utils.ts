import fs from "fs";
import path from "path";
import type { Readable } from "stream";
import type { DocumentClient } from "aws-sdk/lib/dynamodb/document_client";
import type { AWSError } from "aws-sdk/lib/error";
import type { Request } from "aws-sdk/lib/request";
import { expect } from "vitest";

import type { IUserCommunicationPreferences, NotificationRecipient } from "@core/center-sdk";
import { loadConfig, type Api, type IConfig } from "@core/common";
import { Mocks } from "@core/test-utils";

import * as Post from "../api/post";
import type { ISMTPConfig } from "../service/helpers";
import type { SESEmailReceiptEvent } from "../service/ReplyTo";

export const rawReplyEmailFileName = path.join(__dirname, "rawreply.eml");

export const rawReplyEmailFileWithInvalidToAddress = path.join(
  __dirname,
  "rawreplyWithInvalidToAddress.eml",
);

export const replyEmailEvent = fs.readFileSync(
  path.join(__dirname, "ses-replyto-sns-s3-event.json"),
  {
    encoding: "utf8",
  },
);

const parsedSESEvent: SESEmailReceiptEvent = JSON.parse(replyEmailEvent);

export const testTemplate = "testTpl001.html";

const WELCOME_EMAIL_TEMPLATE = "email-templates/WelcomeEmail.html";
const WELCOME_EMAIL_SSO_ENABLED_TEMPLATE = "email-templates/WelcomeEmailSSOEnabled.html";
const WELCOME_EMAIL_TEMPLATE_2023 = "email-templates/WelcomeEmail-2023.html";
const WELCOME_EMAIL_SSO_ENABLED_TEMPLATE_2023 = "email-templates/WelcomeEmailSSOEnabled-2023.html";
const WELCOME_EMAIL_VIRTUAL_CARDS = "email-templates/WelcomeEmailVirtualCard.html";
const REPLACEMENT_EMAIL_VIRTUAL_CARDS = "email-templates/ReplacementEmailVirtualCard.html";
const PASSWORD_LINK_EMAIL_TEMPLATE = "email-templates/PasswordLinkEmail.html";
const PASSWORD_CHANGED_EMAIL_TEMPLATE = "email-templates/PasswordChangedEmail.html";
const RECEIPT_FORWARDING_EMAIL_TEMPLATE = "email-templates/ReceiptForwardingEmail.html";

const tplNameList = new Set([
  WELCOME_EMAIL_TEMPLATE,
  WELCOME_EMAIL_SSO_ENABLED_TEMPLATE,
  WELCOME_EMAIL_TEMPLATE_2023,
  WELCOME_EMAIL_SSO_ENABLED_TEMPLATE_2023,
  WELCOME_EMAIL_VIRTUAL_CARDS,
  REPLACEMENT_EMAIL_VIRTUAL_CARDS,
  PASSWORD_LINK_EMAIL_TEMPLATE,
  PASSWORD_CHANGED_EMAIL_TEMPLATE,
  RECEIPT_FORWARDING_EMAIL_TEMPLATE,
]);

export const link = "test-link";

export const testUser: NotificationRecipient = {
  orgID: "testOrg1",
  ID: "testuserid1",
  loginID: "testuser@example.com",
  firstName: "Test",
  lastName: "User",
  emailAddress: "testuser@example.com",
};

export const user: NotificationRecipient = {
  orgID: "testOrg2",
  ID: "testuserid2",
  loginID: "testuser@realmail.com",
  firstName: "Test",
  lastName: "User",
  emailAddress: "testuser@realmail.com",
};

export const smtpDontForward: ISMTPConfig = {
  fromEmailAddress: "testsender@example.domain",
  serviceName: "emailsUnitTest",
  user: "smtp-user",
  password: "smtp-password",
  ssl: true,
  host: "smtp.aws.someuri",
};

export const smtpForwardingEnabled: ISMTPConfig = {
  fromEmailAddress: "testsender@example.domain",
  serviceName: "emailsUnitTest",
  user: "smtp-user",
  password: "smtp-password",
  ssl: true,
  host: "smtp.aws.someuri",
  forwardEmailAddress: "support@app.getcenter.com",
  forwardResponses: true,
};

export const smtp = smtpDontForward;

export const domainsToIgnore = [
  ".test",
  "zmail.com",
  ".example",
  ".domain",
  ".localhost",
  "example.com",
  "example.net",
  "example.org",
];

export const fakeDbGet = (
  params: DocumentClient.GetItemInput,
): Request<DocumentClient.GetItemOutput, AWSError> => {
  let data = {};

  if (params.Key.name === "smtp") {
    data = {
      Item: {
        name: "smtp",
        data: {
          global: smtp,
        },
      },
    };
  }

  if (params.Key.name === "emails/domains-to-ignore") {
    data = {
      Item: {
        name: "smtp",
        data: {
          global: domainsToIgnore,
        },
      },
    };
  }

  const promise = () => Promise.resolve(data);

  return { promise } as unknown as Request<DocumentClient.GetItemOutput, AWSError>;
};

export const fakeDbPut = (): Request<DocumentClient.PutItemOutput, AWSError> => {
  return { promise: () => Promise.resolve(null) } as unknown as Request<
    DocumentClient.PutItemOutput,
    AWSError
  >;
};

export class FakeS3 {
  region: string;
  config: IConfig;
  stream: string | undefined;
  constructor(region: string) {
    this.region = region;
    this.config = loadConfig();
  }

  headObject = (
    params: { Bucket: string; Key: string },
    cb: (success: unknown, error?: unknown) => unknown,
  ): unknown => {
    expect(params.Bucket).to.equal(this.config.buckets?.config);
    if (tplNameList.has(params.Key)) {
      return cb(null, true);
    }
    if (parsedSESEvent.receipt.action.objectKey == params.Key) {
      return cb(null, true);
    }

    return cb(new Error("not found"));
  };

  getObject = (params: { Bucket: string; Key: string }) => {
    return {
      createReadStream: (): Readable => {
        const stream = this.stream || rawReplyEmailFileName;
        return fs.createReadStream(stream);
      },
      promise: (): Promise<{ Body: string }> => {
        // @ts-expect-error TS2531
        expect(params.Bucket).to.equal(this.config.buckets.config);

        // if (params.Key == parsedSESEvent.receipt.action.objectKey) {
        // 	return { Body: rawReplyEmail };
        // }
        if (tplNameList.has(params.Key)) {
          let templateHtml = "{{name}}/{{loginid}}/{{ raw link }}";

          if (params.Key === PASSWORD_CHANGED_EMAIL_TEMPLATE) {
            templateHtml = `${templateHtml}/{{test_field_one}}/{{test_field_two}}`;
          }

          return Promise.resolve({ Body: templateHtml });
        } else if (params.Key === testTemplate) {
          const template = "{{fname}}/{{loginid}}/{{ raw link }}/TFO/TFT";

          return Promise.resolve({ Body: template });
        } else if (params.Key === `${testTemplate}.json`) {
          const settings = {
            subject: "Test subject SF",
            plainText: `${user.firstName}-${user.loginID}-CONTENT-TFO-TFT`,
            sendCopy: true,
            notifySupport: true,
          };

          return Promise.resolve({ Body: JSON.stringify(settings) });
        } else if (params.Key === "email-templates/reimbursementEmail.html.json") {
          const reimbursementTemplates = fs.readFileSync(
            path.join(__dirname, "reimbursementEmail.html.json"),
            {
              encoding: "utf8",
            },
          );

          return Promise.resolve({ Body: reimbursementTemplates });
        } else if (params.Key === "email-templates/reimbursementEmail.html") {
          const reimbursementEmail = fs.readFileSync(
            path.join(__dirname, "reimbursementEmail.html"),
            {
              encoding: "utf8",
            },
          );

          return Promise.resolve({ Body: reimbursementEmail });
        } else {
          throw new Error("not found");
        }
      },
    };
  };
}

export class MockServiceRequest extends Mocks.ServiceRequest {
  async send() {
    if (this.lambdaFunctionName === "communicationpreferences-v3-0-dev:mock") {
      switch (this.resourcePath) {
        case "/v3.0/{userID}":
          return {
            emails: {
              optOut: false,
              alternateEmail: null,
            },
            pushNotifications: {
              optOut: false,
            },
          } as unknown as IUserCommunicationPreferences;
        default:
          return {};
      }
    } else if (this.lambdaFunctionName === "emails-v3-0-dev:mock") {
      const request = {
        requestBody: this.body,
      } as Api.IRequest;

      switch (this.resourcePath) {
        case "/v3.0/welcomeemail/private":
          return Post.postWelcomeEmailPrivate(request, this.ctx);
        case "/v3.0/welcomeemaillist/private":
          return Post.postWelcomeEmailsListPrivate(request, this.ctx);
        case "/v3.0/passwordresetemail/private":
          return Post.postPasswordResetEmail(request, this.ctx);
        case "/v3.0/passwordchangeemail/private":
          return Post.postPasswordChangeEmailPrivate(request, this.ctx);
        case "/v3.0/receiptemail/private":
          return Post.postReceiptEmailPrivate(request, this.ctx);
        case "/v3.0/sendtemplate/private":
          return Post.postTemplatePrivate(request, this.ctx);
        case "/v3.0/customersupport/sendmail":
          return Post.postCustomerSupportMail(request, this.ctx);
        case "/v3.0/reimbursement/private":
          return Post.postReimbursementEmailPrivate(request, this.ctx);
        default:
          return {};
      }
    }

    return {};
  }
}

export class FakeS3WithInvalidEmail extends FakeS3 {
  constructor(region: string) {
    super(region);

    this.stream = rawReplyEmailFileWithInvalidToAddress;
  }
}
