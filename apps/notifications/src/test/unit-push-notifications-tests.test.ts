import _ from "lodash";
import { afterAll, describe, expect } from "vitest";

import {
  CardBehavior,
  CardFormat,
  CardStatus,
  type ICardApprovalRequest,
  type ICardEntry,
} from "@core/cards-sdk";
import { type IExpense } from "@core/center-sdk";
import { AlertsSubjectCode, ApiResponse, RoleCode } from "@core/common";
import { fake } from "@core/fake-data";
import { Expect, Mocks, type BaseAPITestContext } from "@core/test-utils";
import { SNS } from "@core/test-utils/src/Mocks";

import { DeviceType, Service } from "../service";
import type { SendNotificationToApproverEvent } from "../types";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

// @deprecated Please use vitest.spyOn to mock specific method calls.
class MockServiceRequest extends Mocks.ServiceRequest {
  send() {
    switch (this.lambdaFunctionName.split("-")[0]) {
      case "organizations":
        switch (this.resourcePath) {
          case "/v3.0/{organizationID}":
            return Promise.resolve({ name: "Org Name" });
        }
        break;
      case "users":
        switch (this.resourcePath) {
          case "/v3.0/{userID}/removedevicetoken":
            if (this.ctx.user.pushDeviceTokens?.ios) {
              _.remove(this.ctx.user.pushDeviceTokens?.ios, (token) => {
                return token == this.body.platformARN;
              });
            }
            return Promise.resolve(ApiResponse.noContent());
          case "/v3.0/{userID}/private":
            return Promise.resolve(this.ctx.user);
          case "/v3.0":
            return Promise.resolve({
              items: [
                this.ctx.user,
                // We need an FM user for a couple tests
                fake.users.user({
                  id: "fm-user-id",
                  orgID: this.ctx.user.orgID,
                  roles: [RoleCode.FM],
                }),
              ],
            });
        }
        break;
    }
    throw new Error("Mock API not implemented for " + this.resourcePath + ".");
  }
}

describe("Push Notifications Units tests", () => {
  beforeEach(async (context: BaseAPITestContext) => {
    return await setup(context, { withMongo: true, mockServiceRequest: MockServiceRequest });
  });

  afterAll(teardown);

  describe(`${DeviceType.iOS} notifications`, () => {
    const topicName = "us-wes-ac";
    beforeEach((context: BaseAPITestContext) => {
      context.ctx.user.pushDeviceTokens = {
        [DeviceType.iOS]: [`arn:aws:sns:${topicName}`],
      };
    });

    it("should not send to decommissioned user", async ({ ctx }) => {
      ctx.user.loginDecommissioned = true;

      const mockEvent = {
        userID: "userID",
        ID: "expenseID",
        amount: 1000,
        merchant: { name: "Merchant" },
      } as unknown as IExpense;

      await Service.handleNewExpenseEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      expect(messages ?? [], "SNS topic should be empty").toHaveLength(0);
    });

    it("should contain fields: eventbus-expense-create", async ({ ctx }) => {
      const mockEvent = {
        userID: "userID",
        ID: "expenseID",
        amount: 1000,
        merchant: { name: "Merchant" },
      } as unknown as IExpense;

      await Service.handleNewExpenseEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).APNS);

      expect(result.aps["thread-id"]).to.equal(`${AlertsSubjectCode.NewExpense}_${ctx.user.orgID}`);
      expect(result.aps.category).to.equal(`${AlertsSubjectCode.NewExpense}_${ctx.user.orgID}`);
      expect(result.meta.expenseID).to.equal(mockEvent.ID);
      expect(result.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.meta.userID).to.equal(mockEvent.userID);
      expect(result.subjectCode).to.equal(AlertsSubjectCode.NewExpense);
    });

    it("should contain fields: eventbus-card-ispendingclose", async ({ ctx }) => {
      const mockEvent = {
        cardholderID: "userID",
        orgID: ctx.user.orgID,
        ID: "cardID",
        statusCode: CardStatus.Open,
        isPendingClose: true,
        cardBehavior: CardBehavior.singleTransaction,
      } as unknown as ICardEntry;

      await Service.handleCardIsPendingCloseEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).APNS);

      expect(result.aps["thread-id"]).to.equal(
        `${AlertsSubjectCode.OneTimeCardUsed}_${ctx.user.orgID}`,
      );
      expect(result.aps.category).to.equal(
        `${AlertsSubjectCode.OneTimeCardUsed}_${ctx.user.orgID}`,
      );
      expect(result.subjectCode).to.equal(AlertsSubjectCode.OneTimeCardUsed);
      expect(result.meta.cardID).to.equal(mockEvent.ID);
      expect(result.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.meta.userID).to.equal(mockEvent.cardholderID);
      expect(result.meta.statusCode).to.equal(mockEvent.statusCode);
      expect(result.meta.cardBehavior).to.equal(CardBehavior.singleTransaction);
    });

    it("should contain fields: eventbus-card-updatecardstatus", async ({ ctx }) => {
      const mockEvent = {
        cardholderID: "userID",
        orgID: ctx.user.orgID,
        ID: "cardID",
        statusCode: CardStatus.Open,
        last4: "1234",
      } as unknown as ICardEntry;

      await Service.handleCardStatusChangeEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).APNS);

      expect(result.aps["thread-id"]).to.equal(
        `${AlertsSubjectCode.CardStatusChanged}_${ctx.user.orgID}`,
      );
      expect(result.aps.category).to.equal(
        `${AlertsSubjectCode.CardStatusChanged}_${ctx.user.orgID}`,
      );
      expect(result.meta.cardID).to.equal(mockEvent.ID);
      expect(result.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.meta.userID).to.equal(mockEvent.cardholderID);
      expect(result.meta.statusCode).to.equal(mockEvent.statusCode);
      expect(result.subjectCode).to.equal(AlertsSubjectCode.CardStatusChanged);
    });

    it("should contain fields: eventbus-card-issuecard", async ({ ctx }) => {
      const mockEvent = {
        orgID: ctx.user.orgID,
        ID: "cardID",
        cardholderID: "userID",
        cardFormat: CardFormat.virtual,
      };

      await Service.handleIssueNewCardEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).APNS);

      expect(result.aps["thread-id"]).to.equal(
        `${AlertsSubjectCode.NewCardIssued}_${ctx.user.orgID}`,
      );
      expect(result.aps.category).to.equal(`${AlertsSubjectCode.NewCardIssued}_${ctx.user.orgID}`);
      expect(result.meta.orgID).to.equal(mockEvent.orgID);
      expect(result.meta.userID).to.equal(mockEvent.cardholderID);
      expect(result.meta.cardFormat).to.equal(mockEvent.cardFormat);
      expect(result.meta.cardID).to.equal(mockEvent.ID);
      expect(result.subjectCode).to.equal(AlertsSubjectCode.NewCardIssued);
    });

    it("should contain fields: eventbus-expense-sendnotificationtoapprover", async ({ ctx }) => {
      const mockEvent = {
        spender: {
          ID: "spenderID",
          fullName: "Spender Full Name",
        },
        expenseType: {
          ID: "expenseTypeID",
          name: "Expense Type Name",
        },
        approver: {
          ID: "approverID",
        },
        ID: "expenseID",
        flagged: "",
        amount: 1000,
        merchant: { name: "Merchant" },
      } as unknown as SendNotificationToApproverEvent;

      await Service.handleSendNotificationToApprover(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).APNS);

      expect(result.aps["thread-id"]).to.equal(
        `${AlertsSubjectCode.ApprovalPending}_${ctx.user.orgID}`,
      );
      expect(result.aps.category).to.equal(
        `${AlertsSubjectCode.ApprovalPending}_${ctx.user.orgID}`,
      );
      expect(result.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.meta.userID).to.equal(mockEvent.approver.ID);
      expect(result.meta.expenseID).to.equal(mockEvent.ID);
      expect(result.subjectCode).to.equal(AlertsSubjectCode.ApprovalPending);
    });

    it("should contain fields: eventbus-card-createcardapprovalrequest", async ({ ctx }) => {
      const mockEvent = {
        requestor: "synthetic-user-id",
        cardInfo: {
          userID: "synthetic-user-id",
        },
        cardApprovalRequestID: "cardApprovalRequestID",
        purpose: "Purpose",
      } as unknown as ICardApprovalRequest & { cardApprovalRequestID: string };

      await Service.handleCardApprovalRequestNotification(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).APNS);

      expect(result.aps["thread-id"]).to.equal(
        `${AlertsSubjectCode.CardApprovalRequest}_${ctx.user.orgID}`,
      );
      expect(result.aps.category).to.equal(
        `${AlertsSubjectCode.CardApprovalRequest}_${ctx.user.orgID}`,
      );
      expect(result.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.meta.userID).to.equal("fm-user-id");
      expect(result.subjectCode).to.equal(AlertsSubjectCode.CardApprovalRequest);
    });
  });

  describe(`${DeviceType.Android} notifications`, () => {
    const topicName = "us-wes-ac";
    beforeEach((context: BaseAPITestContext) => {
      context.ctx.user.pushDeviceTokens = {
        [DeviceType.Android]: [`arn:aws:sns:${topicName}`],
      };
    });

    it("should not send to decommissioned user", async ({ ctx }) => {
      ctx.user.loginDecommissioned = true;

      const mockEvent = {
        userID: "userID",
        ID: "expenseID",
        amount: 1000,
        merchant: { name: "Merchant" },
      } as unknown as IExpense;

      await Service.handleNewExpenseEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      expect(messages ?? [], "SNS topic should be empty").toHaveLength(0);
    });

    it("should contain fields: eventbus-expense-create", async ({ ctx }) => {
      const mockEvent = {
        userID: "userID",
        ID: "expenseID",
        amount: 1000,
        merchant: { name: "Merchant" },
      } as unknown as IExpense;

      await Service.handleNewExpenseEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).GCM);

      expect(result.data.meta.expenseID).to.equal(mockEvent.ID);
      expect(result.data.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.data.meta.userID).to.equal(mockEvent.userID);
      expect(result.data.subjectCode).to.equal(AlertsSubjectCode.NewExpense);
    });

    it("should contain fields: eventbus-card-ispendingclose", async ({ ctx }) => {
      const mockEvent = {
        cardholderID: "userID",
        orgID: ctx.user.orgID,
        ID: "cardID",
        statusCode: CardStatus.Open,
        isPendingClose: true,
        cardBehavior: CardBehavior.singleTransaction,
      } as unknown as ICardEntry;

      await Service.handleCardIsPendingCloseEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).GCM);

      expect(result.data.subjectCode).to.equal(AlertsSubjectCode.OneTimeCardUsed);
      expect(result.data.meta.cardID).to.equal(mockEvent.ID);
      expect(result.data.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.data.meta.userID).to.equal(mockEvent.cardholderID);
      expect(result.data.meta.statusCode).to.equal(mockEvent.statusCode);
      expect(result.data.meta.cardBehavior).to.equal(CardBehavior.singleTransaction);
    });

    it("should contain fields: eventbus-card-updatecardstatus", async ({ ctx }) => {
      const mockEvent = {
        cardholderID: "userID",
        orgID: ctx.user.orgID,
        ID: "cardID",
        statusCode: CardStatus.Open,
        last4: "1234",
      } as unknown as ICardEntry;

      await Service.handleCardStatusChangeEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).GCM);

      expect(result.data.meta.cardID).to.equal(mockEvent.ID);
      expect(result.data.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.data.meta.userID).to.equal(mockEvent.cardholderID);
      expect(result.data.meta.statusCode).to.equal(mockEvent.statusCode);
      expect(result.data.subjectCode).to.equal(AlertsSubjectCode.CardStatusChanged);
    });

    it("should contain fields: eventbus-card-issuecard", async ({ ctx }) => {
      const mockEvent = {
        orgID: ctx.user.orgID,
        ID: "cardID",
        cardholderID: "userID",
        cardFormat: CardFormat.virtual,
      };

      await Service.handleIssueNewCardEvent(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).GCM);

      expect(result.data.meta.orgID).to.equal(mockEvent.orgID);
      expect(result.data.meta.userID).to.equal(mockEvent.cardholderID);
      expect(result.data.meta.cardFormat).to.equal(mockEvent.cardFormat);
      expect(result.data.meta.cardID).to.equal(mockEvent.ID);
      expect(result.data.subjectCode).to.equal(AlertsSubjectCode.NewCardIssued);
    });

    it("should contain fields: eventbus-expense-sendnotificationtoapprover", async ({ ctx }) => {
      const mockEvent = {
        spender: {
          ID: "spenderID",
          fullName: "Spender Full Name",
        },
        expenseType: {
          ID: "expenseTypeID",
          name: "Expense Type Name",
        },
        approver: {
          ID: "approverID",
        },
        ID: "expenseID",
        flagged: "",
        amount: 1000,
        merchant: { name: "Merchant" },
      } as unknown as SendNotificationToApproverEvent;

      await Service.handleSendNotificationToApprover(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).GCM);

      expect(result.data.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.data.meta.userID).to.equal(mockEvent.approver.ID);
      expect(result.data.meta.expenseID).to.equal(mockEvent.ID);
      expect(result.data.subjectCode).to.equal(AlertsSubjectCode.ApprovalPending);
    });

    it("should contain fields: eventbus-card-createcardapprovalrequest", async ({ ctx }) => {
      const mockEvent = {
        requestor: "synthetic-user-id",
        cardInfo: {
          userID: "synthetic-user-id",
        },
        cardApprovalRequestID: "cardApprovalRequestID",
        purpose: "Purpose",
      } as unknown as ICardApprovalRequest & { cardApprovalRequestID: string };

      await Service.handleCardApprovalRequestNotification(mockEvent, ctx);

      const messages = SNS.getMessages(ctx, topicName);
      Expect.exists(messages);
      expect(messages.length, "SNS topic should have 1 message").to.equal(1);
      const result = JSON.parse(JSON.parse(messages.pop()!.message).GCM);

      expect(result.data.meta.orgID).to.equal(ctx.user.orgID);
      expect(result.data.meta.userID).to.equal("fm-user-id");
      expect(result.data.subjectCode).to.equal(AlertsSubjectCode.CardApprovalRequest);
    });
  });
});
