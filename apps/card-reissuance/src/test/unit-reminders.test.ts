import { describe, expect, it } from "vitest";

import { AlertsSubjectCode, CardReissuanceReminders as R, RoleCode } from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { createReminders } from "../consts/reminders";
import timeline from "../consts/timeline.json";
import { EnrichedReissuance, IReminderNotification, IReminderTypeConfig } from "../consts/types";
import { RenewalStatus } from "../modules/reissuance/dto/reissuance.dto";

describe("createReminders", () => {
  const mockConfig: IReminderTypeConfig = timeline as unknown as IReminderTypeConfig;

  const mockEntity: EnrichedReissuance = {
    accountCode: "XXYYZZ",
    daysBeforeExpiry: 150,
    expirationDate: "2023-12-31",
    orgID: "org123",
    programID: "program123",
    renewalStatus: RenewalStatus.none,
    expirationYYMM: "2312",
    hasActiveCards: false,
    isActive: true,
    usersByRole: {
      [RoleCode.FM]: ["user1", "user2"],
    },
    userMap: {},
    cardsMapByFormat: {
      physical: [],
      virtual: [],
    },
    remindersSent: {},
    hasUsersWithUnverifiedAddress: false,
    hasUsersWithVirtualCards: false,
    orgName: "org123",
    usersWithUnverifiedAddress: [],
    userMapWithCards: {},
  };

  it("should create reminders with correct properties", () => {
    const reminders = createReminders({ config: mockConfig, CS_EMAILS_BUCKET: "bucket" });

    expect(reminders).toHaveLength(15);

    const [emailReminder] = reminders;
    expect(emailReminder?.id).toBe("email-set-shipping-preference-selection");
    expect(emailReminder?.description).toBe("Email FM to set a shipping preference");
    expect(emailReminder?.involvedRoles).toEqual([RoleCode.FM]);
    expect(emailReminder?.type).toBe("email");
    expect(emailReminder?.conditions).toEqual([
      {
        property: "daysBeforeExpiry",
        operator: ConditionOperator.EQ,
        value: timeline["email-set-shipping-preference-selection"].execute.daysBeforeExpiration,
      },
      {
        property: "shippingPreference.preference",
        operator: ConditionOperator.NOTEXISTS,
        value: true,
      },
      {
        property: "hasActiveCards",
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: "remindersSent.email-set-shipping-preference-selection",
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ]);
    expect(emailReminder?.if).toBe(LogicalOperator.All);
  });

  it("should generate correct email content", async () => {
    const reminders = createReminders({ config: mockConfig, CS_EMAILS_BUCKET: "bucket" });
    const [emailReminder] = reminders;
    const emailFields = { expirationDate: "2023-12-31" };
    const content = await emailReminder?.content({ ...mockEntity, emailFields });
    expect(content).toEqual({
      fields: emailFields,
      attachments: [],
      template: `email-templates/${R.EMAIL_SET_SHIPPING_PREFERENCE_SELECTION}.html`,
    });
  });

  it("should generate correct push notification content", async () => {
    const reminders = createReminders({ config: mockConfig, CS_EMAILS_BUCKET: "bucket" });
    const pushApproachingNewExpirationSpenderReminder = reminders.find(
      (e) => e.id === R.PUSH_CARD_RENEWAL_NOTIFICATION,
    );
    const content = (await pushApproachingNewExpirationSpenderReminder?.content(
      mockEntity,
    )) as IReminderNotification;

    if (Object.prototype.hasOwnProperty.call(content, "meta")) {
      delete content.meta;
    }
    expect(content).toEqual({
      subjectCode: AlertsSubjectCode.PushCardRenewalNotification,
      orgID: "org123",
      pushNotificationBody:
        "Your virtual cards are expiring soon and will auto-renew in 30 days. Tap to learn more",
      pushNotificationTitle: "Virtual card will renew soon",
    });
  });
});

describe("reminders and config parity setup", () => {
  it("timeline.json should contain keys of reminders", () => {
    const reminderKeys = Object.values(R);
    reminderKeys.forEach((reminder) => {
      expect((timeline as Record<string, unknown>)[reminder as string]).to.exist;
    });
  });
  it("each id of Reminder should be unique", () => {
    const reminderIds = Object.values(R);
    const uniqueIds = new Set(reminderIds);
    expect(uniqueIds.size).toBe(reminderIds.length);
  });
});
