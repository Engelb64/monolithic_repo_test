import _ from "lodash";
import { afterAll, describe, expect } from "vitest";

import { fake } from "@core/fake-data";
import { type BaseAPITestContext } from "@core/test-utils";

import {
  Frequency,
  NotificationType,
  type IEmailNotification,
  type LowCardBalanceMetaInfo,
} from "../types";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

const TEST_ORG = fake.cid.ID();

const LowCardBalance = {
  type: NotificationType.LOW_CARD_BALANCE,
  recipients: ["user1", "user2"],
  meta: {
    threshold: 0.2,
  },
  isEnabled: true,
};

const LowProgramFund = {
  type: NotificationType.LOW_PROGRAM_FUNDS,
  recipients: ["user2"],
  meta: {
    threshold: 1000,
  },
  isEnabled: true,
};

const CardDeclines = {
  type: NotificationType.CARD_DECLINES,
  recipients: ["user3"],
  isEnabled: true,
};

const SubmittalReminders = {
  type: NotificationType.SUBMITTAL_REMINDERS,
  recipients: ["user1"],
  meta: {
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    frequency: Frequency.Weekly,
  },
  isEnabled: true,
};

const ApprovalReminders = {
  type: NotificationType.APPROVAL_REMINDERS,
  recipients: ["user1"],
  meta: {
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    frequency: Frequency.LastWeekOfTheMonth,
  },
  isEnabled: true,
};

const Reimbursements = {
  type: NotificationType.REIMBURSEMENTS,
  recipients: ["user3"],
  isEnabled: true,
};

const testNotifications = {
  ID: TEST_ORG,
  data: [
    LowCardBalance,
    LowProgramFund,
    CardDeclines,
    SubmittalReminders,
    ApprovalReminders,
    Reimbursements,
  ],
};

describe("Notifications Service Unit Tests", () => {
  beforeEach(async (context: BaseAPITestContext) => {
    const runAfter = await setup(context, { withMongo: true });

    context.ctx.user.orgID = TEST_ORG;

    return runAfter;
  });

  afterAll(teardown);

  describe("GET /v3.0/emails", () => {
    it("Should return empty array", async ({ callAPI }) => {
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });
      expect(response.body).to.have.lengthOf(0);
    });
  });

  describe("POST /v3.0/emails", () => {
    it("Should add notification settings", async ({ callAPI }) => {
      let response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testNotifications.data,
      });

      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });
      const orgNotifications = response.body;
      expect(orgNotifications).to.have.lengthOf(testNotifications.data.length);
      expect(orgNotifications).to.deep.equal(testNotifications.data);
    });

    it("Should add notification setting for another org", async ({ callAPI, ctx }) => {
      ctx.user.orgID = fake.cid.ID();
      const testData = [
        {
          type: "LOW_CARD_BALANCE",
          isEnabled: false,
          recipients: [],
          meta: null,
        },
        {
          type: "LOW_PROGRAM_FUNDS",
          isEnabled: false,
          recipients: [],
          meta: null,
        },
        {
          type: "CARD_DECLINES",
          isEnabled: false,
          recipients: [],
        },
        {
          type: "SUBMITTAL_REMINDERS",
          isEnabled: true,
          recipients: ["61b222e08c2ddf0070c450d5", "62667042c5951a006feb7ba5"],
          meta: {
            daysOfWeek: [3],
            frequency: "weekly",
          },
        },
        {
          type: "APPROVAL_REMINDERS",
          isEnabled: true,
          recipients: ["61b222e08c2ddf0070c450d5", "62667042c5951a006feb7ba5"],
          meta: {
            daysOfWeek: [3],
            frequency: "weekly",
          },
        },
        {
          type: "REIMBURSEMENTS",
          isEnabled: false,
          recipients: [],
        },
      ];
      let response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });

      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });
      const orgNotifications = response.body;
      expect(orgNotifications).to.have.lengthOf(testData.length);
      expect(orgNotifications).to.deep.equal(testData);
    });

    it("Should update an org notification", async ({ callAPI }) => {
      const testData = _.cloneDeep(testNotifications.data);
      let response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });
      const orgNotifications = response.body;
      expect(orgNotifications).to.have.lengthOf(testData.length);
      expect(orgNotifications).to.deep.equal(testData);

      // Should update low card balance notifications
      const updatedData = _.cloneDeep<IEmailNotification[]>(testData);
      const [
        lowCardBalance,
        lowProgramFund,
        cardDeclines,
        submittalReminders,
        approvalReminders,
        reimbursements,
      ] = updatedData;
      // @ts-expect-error this needs to be looked at
      lowCardBalance.recipients = ["User 3", "User 4"];
      // @ts-expect-error this needs to be looked at
      (lowCardBalance.meta as LowCardBalanceMetaInfo).threshold = 0.33;
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: updatedData,
      });
      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });
      let updatedOrgNotifications = response.body;
      expect(updatedOrgNotifications).to.have.lengthOf(updatedData.length);
      expect(updatedOrgNotifications).to.deep.equal(updatedData);

      // Should update low program funds notifications
      // @ts-expect-error this needs to be looked at
      lowProgramFund.recipients = ["User 5", "User 6"];
      // @ts-expect-error this needs to be looked at
      (lowProgramFund.meta as LowCardBalanceMetaInfo).threshold = 1000000;
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: updatedData,
      });
      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });

      updatedOrgNotifications = response.body;
      expect(updatedOrgNotifications).to.have.lengthOf(updatedData.length);
      expect(updatedOrgNotifications).to.deep.equal(updatedData);

      // Should update card declines notifications
      // @ts-expect-error this needs to be looked at
      cardDeclines.recipients = ["User 7", "User 8"];
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: updatedData,
      });
      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });

      updatedOrgNotifications = response.body;
      expect(updatedOrgNotifications).to.have.lengthOf(updatedData.length);
      expect(updatedOrgNotifications).to.deep.equal(updatedData);

      // Should update submittal reminders notifications
      // @ts-expect-error this needs to be looked at
      submittalReminders.recipients = ["User 8", "User 9"];
      // @ts-expect-error this needs to be looked at
      submittalReminders.meta.daysOfWeek = [4, 5, 6];
      // @ts-expect-error this needs to be looked at
      submittalReminders.meta.frequency = Frequency.LastWeekOfTheMonth;
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: updatedData,
      });
      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });

      updatedOrgNotifications = response.body;
      expect(updatedOrgNotifications).to.have.lengthOf(updatedData.length);
      expect(updatedOrgNotifications).to.deep.equal(updatedData);

      // Should update approval reminders notifications
      // @ts-expect-error this needs to be looked at
      approvalReminders.recipients = ["User 10", "User 11"];
      // @ts-expect-error this needs to be looked at
      approvalReminders.meta.daysOfWeek = [0, 1, 2];
      // @ts-expect-error this needs to be looked at
      approvalReminders.meta.frequency = Frequency.Weekly;
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: updatedData,
      });
      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });

      updatedOrgNotifications = response.body;
      expect(updatedOrgNotifications).to.have.lengthOf(updatedData.length);
      expect(updatedOrgNotifications).to.deep.equal(updatedData);

      // Should update reimbursement notifications
      // @ts-expect-error this needs to be looked at
      reimbursements.recipients = ["User 12", "User 13"];
      response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: updatedData,
      });
      expect(response.statusCode).to.equal(204);
      response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/emails",
      });

      updatedOrgNotifications = response.body;
      expect(updatedOrgNotifications).to.have.lengthOf(updatedData.length);
      expect(updatedOrgNotifications).to.deep.equal(updatedData);
    });

    it("shouldn't allow update low card balance notifications if recipients field has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowCardBalance)];
      // @ts-expect-error TS2322
      testData[0].recipients = "Invalid user list";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update low card balance notifications if meta field has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowCardBalance)];
      // @ts-expect-error TS2322
      testData[0].meta = "Invalid meta";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update low card balance notifications if threshold has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowCardBalance)];
      // @ts-expect-error TS2322
      testData[0].meta.threshold = "Some text";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update low card balance notifications if threshold is 1", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowCardBalance)];
      testData[0]!.meta.threshold = 1;
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(204);
    });

    it("shouldn't allow update low card balance notifications if threshold more than 1", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowCardBalance)];
      testData[0]!.meta.threshold = 12;
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update low card balance notifications if threshold is zero", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowCardBalance)];
      testData[0]!.meta.threshold = 0;
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update low program fund notifications if recipients field has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowProgramFund)];
      // @ts-expect-error TS2322
      testData[0]!.recipients = "Invalid user list";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update low program fund notifications if meta field has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowProgramFund)];
      // @ts-expect-error TS2322
      testData[0].meta = "Invalid meta";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update low program fund notifications if threshold has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowProgramFund)];
      // @ts-expect-error TS2322
      testData[0].meta.threshold = "Some text";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update low program fund notifications if threshold is zero", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(LowProgramFund)];
      testData[0]!.meta.threshold = 0;
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update card declines notifications if recipients field has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(CardDeclines)];
      // @ts-expect-error TS2322
      testData[0].recipients = "Invalid user list";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update submittal reminders notifications if recipients field has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(SubmittalReminders)];
      // @ts-expect-error TS2322
      testData[0].recipients = "Invalid user list";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update submittal reminders notifications if meta field has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(SubmittalReminders)];
      // @ts-expect-error TS2322
      testData[0].meta = "Invalid meta";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update submittal reminders notifications if daysOfWeek has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(SubmittalReminders)];
      // @ts-expect-error TS2322
      testData[0].meta.daysOfWeek = "Some text";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update submittal reminders notifications if daysOfWeek contains invalid format of value", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(SubmittalReminders)];
      // @ts-expect-error TS2322
      testData[0]!.meta.daysOfWeek = ["Some text"];
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update submittal reminders notifications if daysOfWeek contains value that is less than 0", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(SubmittalReminders)];
      testData[0]!.meta.daysOfWeek = [-1, 0, 1];
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update submittal reminders notifications if daysOfWeek contains value that is greater that zero", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(SubmittalReminders)];
      testData[0]!.meta.daysOfWeek = [1, 2, 7];
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });

    it("shouldn't allow update submittal reminders notifications if frequency has invalid format", async ({
      callAPI,
    }) => {
      const testData = [_.cloneDeep(SubmittalReminders)];
      // @ts-expect-error TS2322
      testData[0].meta.daysOfWeek = "Some text";
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/emails",
        body: testData,
      });
      expect(response.statusCode).to.equal(400);
    });
  });
});
