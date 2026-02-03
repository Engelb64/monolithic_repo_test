import { describe, expect, vi, beforeEach as viBeforeEach, it as viIt } from "vitest";

import {
  NotificationRecipient,
  NotificationType,
  ReimbursementEventType,
  type TNotificationType,
  type TReimbursementEventType,
} from "@core/center-sdk";
import { Utils } from "@core/common";

import * as helpers from "../service/helpers";
import type { ISMTPConfig } from "../service/helpers";
import { type IReimbursementParams } from "../types/api/ReimbursementEmail";
import { setup, type EmailsTestContext } from "./setup-unit-tests";
import { smtpForwardingEnabled } from "./utils";

type ReimbursementEvents = Record<
  TNotificationType,
  { eventType: TReimbursementEventType; requiredFields: string[]; notifySupport?: true }[]
>;

type ReimbursementEmailsTestContext = EmailsTestContext & {
  mockCommonParams: IReimbursementParams;
  mockFmParams: IReimbursementParams;
  mockSpParams: IReimbursementParams;
  params: IReimbursementParams;
  smtp: ISMTPConfig;
};

const beforeEach = viBeforeEach<ReimbursementEmailsTestContext>;

const it = viIt<ReimbursementEmailsTestContext>;

const reimbursementEvents: ReimbursementEvents = {
  [NotificationType.FM]: [
    {
      eventType: ReimbursementEventType.AccountCreated,
      requiredFields: [],
    },
    {
      eventType: ReimbursementEventType.AccountVerified,
      requiredFields: [],
    },
    {
      eventType: ReimbursementEventType.AccountSuspended,
      requiredFields: [],
      notifySupport: true,
    },
    {
      eventType: ReimbursementEventType.VerificationDocRequired,
      requiredFields: [],
    },
    {
      eventType: ReimbursementEventType.VerificationDocUploaded,
      requiredFields: [],
    },
    {
      eventType: ReimbursementEventType.VerificationDocApproved,
      requiredFields: [],
    },
    {
      eventType: ReimbursementEventType.VerificationDocFailed,
      requiredFields: [],
      notifySupport: true,
    },
    {
      eventType: ReimbursementEventType.FundingSourceAdded,
      requiredFields: ["bankAccountNickName", "financialInstitutionName", "timestamp"],
    },
    {
      eventType: ReimbursementEventType.FundingSourceVerified,
      requiredFields: ["bankAccountNickName", "timestamp"],
    },
    {
      eventType: ReimbursementEventType.FundingSourceRemoved,
      requiredFields: ["bankAccountNickName", "timestamp"],
    },
    {
      eventType: ReimbursementEventType.MicroDepositsInitiated,
      requiredFields: ["financialInstitutionName", "bankAccountNickName", "timestamp"],
    },
    {
      eventType: ReimbursementEventType.MicroDepositsCompleted,
      requiredFields: ["financialInstitutionName", "bankAccountNickName", "timestamp"],
    },
    {
      eventType: ReimbursementEventType.MicroDepositsFailed,
      requiredFields: ["financialInstitutionName", "bankAccountNickName", "timestamp"],
      notifySupport: true,
    },

    {
      eventType: ReimbursementEventType.PaymentInitiated,
      requiredFields: [
        "financialInstitutionName",
        "bankAccountNickName",
        "totalBatchedTransferAmount",
        "timestamp",
      ],
    },
    {
      eventType: ReimbursementEventType.PaymentUnsuccessful,
      requiredFields: ["totalBatchedTransferAmount", "timestamp"],
      notifySupport: true,
    },
    {
      eventType: ReimbursementEventType.PaymentCancelled,
      requiredFields: ["totalBatchedTransferAmount", "timestamp"],
    },
    {
      eventType: ReimbursementEventType.PaymentSuccessful,
      requiredFields: [
        "financialInstitutionName",
        "bankAccountNickName",
        "totalBatchedTransferAmount",
        "timestamp",
      ],
    },
  ],
  [NotificationType.SP]: [
    {
      eventType: ReimbursementEventType.AccountCreated,
      requiredFields: [],
    },
    {
      eventType: ReimbursementEventType.AccountVerified,
      requiredFields: [],
    },
    {
      eventType: ReimbursementEventType.AccountSuspended,
      requiredFields: [],
      notifySupport: true,
    },
    {
      eventType: ReimbursementEventType.FundingSourceAdded,
      requiredFields: [
        "spenderBankAccountNickName",
        "spenderFinancialInstitutionName",
        "timestamp",
      ],
    },
    {
      eventType: ReimbursementEventType.FundingSourceVerified,
      requiredFields: ["spenderBankAccountNickName", "timestamp"],
    },
    {
      eventType: ReimbursementEventType.FundingSourceRemoved,
      requiredFields: ["spenderBankAccountNickName", "timestamp"],
    },
    {
      eventType: ReimbursementEventType.MicroDepositsInitiated,
      requiredFields: [
        "spenderFinancialInstitutionName",
        "spenderBankAccountNickName",
        "timestamp",
      ],
    },
    {
      eventType: ReimbursementEventType.MicroDepositsCompleted,
      requiredFields: [
        "spenderFinancialInstitutionName",
        "spenderBankAccountNickName",
        "timestamp",
      ],
    },
    {
      eventType: ReimbursementEventType.MicroDepositsFailed,
      requiredFields: [
        "spenderFinancialInstitutionName",
        "spenderBankAccountNickName",
        "timestamp",
      ],
      notifySupport: true,
    },
    {
      eventType: ReimbursementEventType.PaymentInitiated,
      requiredFields: [
        "organizationName",
        "spenderCustomerName",
        "spenderBatchedTransferAmount",
        "timestamp",
      ],
    },
    {
      eventType: ReimbursementEventType.PaymentUnsuccessful,
      requiredFields: [
        "organizationName",
        "spenderCustomerName",
        "spenderBatchedTransferAmount",
        "timestamp",
      ],
      notifySupport: true,
    },
    {
      eventType: ReimbursementEventType.PaymentCancelled,
      requiredFields: [
        "organizationName",
        "spenderCustomerName",
        "spenderBatchedTransferAmount",
        "timestamp",
      ],
    },
    {
      eventType: ReimbursementEventType.PaymentSuccessful,
      requiredFields: [
        "organizationName",
        "spenderCustomerName",
        "spenderBatchedTransferAmount",
        "timestamp",
      ],
    },
  ],
};

describe("Reimbursement notification service", () => {
  beforeEach((context) => {
    const runAfter = setup(context);

    context.smtp = smtpForwardingEnabled;
    context.smtp.supportPhone = "123.456.789";
    context.mockCommonParams = {
      eventType: ReimbursementEventType.AccountCreated,
      notificationType: NotificationType.FM,
      timestamp: new Date().toUTCString(),
      accountCode: "code",
      orgID: "123",
      recipients: [
        {
          ID: "1",
          orgID: "1a",
          firstName: "Recipient",
          lastName: "One",
          emailAddress: "recipientone@getcenter.com",
          loginID: "recipientone@getcenter.com",
        },
        {
          ID: "2",
          orgID: "2b",
          firstName: "Recipient",
          lastName: "two",
          emailAddress: "recipienttwo@getcenter.com",
          loginID: "recipienttwo@getcenter.com",
        },
      ],
      spenderCustomerName: "Spender",
      spenderBankAccountNickName: "Test",
    };
    context.mockFmParams = {
      ...context.mockCommonParams,
      customerName: "John",
      financialInstitutionName: "Bank of America",
      bankAccountNickName: "Test Bank Account",
      totalBatchedTransferAmount: 10000,
    };

    context.mockSpParams = {
      ...context.mockCommonParams,
      spenderFinancialInstitutionName: "U.S. Bank",
      spenderBatchedTransferAmount: 1000,
      organizationName: "Nevarro",
    };
    context.params = { ...context.mockFmParams };

    return runAfter;
  });

  (Object.keys(reimbursementEvents) as (keyof typeof reimbursementEvents)[]).forEach(
    (notificationType) => {
      reimbursementEvents[notificationType].forEach((r) => {
        it(`Should send email  Notification type: ${notificationType} Event type: ${r.eventType} To recipients`, async ({
          getCtx,
          mockSpParams,
          mockFmParams,
          smtp,
        }) => {
          let name: string | undefined;
          let email: any;
          let params: IReimbursementParams;

          if (notificationType === NotificationType.SP) {
            params = { ...mockSpParams };
            name = params.spenderCustomerName;
          } else {
            params = { ...mockFmParams };
            name = params.customerName;
          }
          params.eventType = r.eventType;
          params.notificationType = notificationType;
          vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
            sendMail: (e) => {
              email = e;
              return Promise.resolve({ messageId: "random" });
            },
          });

          const request = Utils.getLambdaServiceRequest(
            "emails",
            3,
            0,
            "POST",
            "/v3.0/reimbursement/private",
            getCtx({ smtp }),
          );

          request.body = params;
          const response = await request.send();
          const { recipients } = params;
          expect(response.statusCode).equal(204);
          expect(email.text).contains(name);
          expect(email.from).to.equal(`${smtp.serviceName} <${smtp.fromEmailAddress}>`);
          expect(email.to).deep.equal(helpers.getRecipientsList(recipients));
          expect(email.bcc).to.equal(r.notifySupport ? smtp.forwardEmailAddress : undefined);
          r.requiredFields.forEach((field) => expect(email.text).contain(params[field]));
        });
      });
    },
  );

  it("If  wrong notification type ", async ({ getCtx, smtp, params }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/reimbursement/private",
      getCtx({ smtp }),
    );
    delete params.financialInstitutionName;
    params.notificationType = "something" as any;
    request.body = params;

    try {
      await request.send();
    } catch (err) {
      params.notificationType = NotificationType.FM;
      // @ts-expect-error TS18046
      expect(err.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(err.body).to.match(/Invalid request. Parameter/);
    }
  });

  it("If  wrong event type ", async ({ getCtx, smtp, params }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/reimbursement/private",
      getCtx({ smtp }),
    );
    params.eventType = "something" as any;
    request.body = params;

    try {
      await request.send();
    } catch (err) {
      params.eventType = ReimbursementEventType.PaymentSuccessful;
      // @ts-expect-error TS18046
      expect(err.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(err.body).to.match(/Invalid request. Parameter/);
    }
  });

  it("If  missing required parameters ", async ({ getCtx, smtp, params, mockFmParams }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/reimbursement/private",
      getCtx({ smtp }),
    );
    delete params.financialInstitutionName;
    delete params.bankAccountNickName;
    params.eventType = ReimbursementEventType.PaymentInitiated;
    params.timestamp = mockFmParams.timestamp;
    request.body = params;

    try {
      await request.send();
    } catch (err) {
      params.financialInstitutionName = mockFmParams.financialInstitutionName;
      params.bankAccountNickName = mockFmParams.bankAccountNickName;
      // @ts-expect-error TS18046
      expect(err.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(err.body).to.equal(
        "Invalid request. Missing required parameter ''bankAccountNickName','financialInstitutionName''.",
      );
    }
  });

  it("If recipients required parameters are not valid ", async ({
    getCtx,
    smtp,
    params,
    mockCommonParams,
  }) => {
    vi.spyOn(helpers, "initializeEmailTransporter").mockResolvedValue({
      sendMail: () => Promise.resolve({ messageId: "random" }),
    });

    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/reimbursement/private",
      getCtx({ smtp }),
    );
    // @ts-expect-error TS2790
    delete params.recipients;
    params.recipients = [{} as NotificationRecipient];
    params.eventType = ReimbursementEventType.PaymentInitiated;
    request.body = params;

    try {
      await request.send();
    } catch (err) {
      params.recipients = mockCommonParams.recipients;
      // @ts-expect-error TS18046
      expect(err.statusCode).to.equal(400);
      // @ts-expect-error TS18046
      expect(err.body).to.equal(
        "Invalid request. User object malformed: ID, firstName, lastName, emailAddress props are required",
      );
    }
  });
});
