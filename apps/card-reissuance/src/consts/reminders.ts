import { S3 } from "aws-sdk";

import { type ICard } from "@core/cards-sdk";
import {
  AlertsSubjectCode,
  AWSUtils,
  IUser,
  CardReissuanceReminders as R,
  RoleCode,
  Utils,
} from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { AllowedReminder } from "../modules/reissuance/dto/reminders-sent.dto";
import { ShippingPreference } from "../modules/reissuance/dto/shipping-preference.dto";
import {
  EnrichedReissuance,
  IReminderTypeConfig,
  ISendMailBatchParams,
  NotificationMetaReminderInput,
  ReminderContent,
  ReminderType,
} from "./types";

export const emailCSBucket = "cid-stage-cs-emails-a7078089-c4d3-4d38-94e2-47abf58cac24";

export const allowedFields = {
  hasActiveCards: "hasActiveCards",
  daysBeforeExpiry: "daysBeforeExpiry",
  "shippingPreference.preference": "shippingPreference.preference",
};
export type IAttachment = {
  content: any;
  contentType: string;
  cid?: string;
  contentDisposition?: any;
  contentId?: string;
  filename?: string;
  headers?: any[];
  originalContentType?: string;
  partId?: string;
  release?: () => unknown;
  size?: number;
};

export type IPushNotificationParams = {
  content: string;
  subject: string;
};

const emailData = ({
  fields,
  template,
  attachments = [],
}: {
  fields: object;
  template: string;
  attachments?: IAttachment[];
}): ISendMailBatchParams => {
  return {
    fields,
    attachments,
    template: `email-templates/${template}.html`,
  };
};

export class Recipients {
  static getUsersByID = (userIds: string[], usersMap: Record<string, IUser>) => {
    const uniqueUserIds = new Map<string, IUser>();
    for (const userId of userIds) {
      if (!usersMap[userId]) {
        throw new Error(`No user found with id ${userId} in the userMap`);
      }
      // @ts-expect-error TS2345
      uniqueUserIds.set(userId, usersMap[userId]);
    }
    return [...uniqueUserIds.values()];
  };

  static getByRole(entity: EnrichedReissuance, role: RoleCode): IUser[] {
    const { usersByRole, userMap } = entity;
    if (!usersByRole[role]) {
      throw new Error(`No users with a role of ${role} were found found`);
    }
    // @ts-expect-error TS2345
    return Recipients.getUsersByID(usersByRole[role], userMap);
  }

  static getCardHoldersByCardFormat(
    entity: EnrichedReissuance,
    cardFormat: "physical" | "virtual",
  ): IUser[] {
    const { cardsMapByFormat, userMap } = entity;
    const cardsList = cardsMapByFormat[cardFormat];
    if (!cardsList?.length) throw new Error(`No cardList found with a cardFormat of ${cardFormat}`);
    return Recipients.getUsersByID(
      cardsList.map((card) => card.cardholderID),
      userMap,
    );
  }

  static getUsersWithoutVerifiedAddress(entity: EnrichedReissuance): IUser[] {
    const { cardsMapByFormat, userMap } = entity;
    const physicalCards = cardsMapByFormat["physical"];
    const users = this.getUsersByID(
      physicalCards.map((card) => card.cardholderID),
      userMap,
    );
    return users.filter((user) => !user?.billingAddress?.isVerified);
  }
}

function getNestedValue(obj: object, key: string): unknown {
  const keys = key.split(".");
  let result = obj;

  for (const k of keys) {
    if (result[k] === undefined) {
      return undefined;
    }
    result = result[k];
  }

  return result;
}

const defaultKey = "execute.daysBeforeExpiration";
export const getChronoTrigger = ({
  config,
  reminder,
  defaultVal,
  key,
}: {
  config: IReminderTypeConfig;
  defaultVal: number;
  reminder: AllowedReminder;
  key?: string;
}) => {
  const reminderConfig = config[reminder];
  const keyToUse = key ?? defaultKey;
  if (!defaultVal) throw new Error("defaultVal is required");
  const value = getNestedValue(reminderConfig, keyToUse);
  if (!value)
    throw new Error(
      `No value found for key ${keyToUse} in reminder ${JSON.stringify(reminder)} config`,
    );

  return value ?? defaultVal;
};

export const createReminders = ({
  config,
  CS_EMAILS_BUCKET,
}: {
  CS_EMAILS_BUCKET: string;
  config: IReminderTypeConfig;
}): ReminderType[] => [
  {
    id: R.EMAIL_SET_SHIPPING_PREFERENCE_SELECTION,
    //  https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1153-49862&node-type=instance&t=CwfF9swL1sAdaMsG-0
    dedupRecipients: true,
    description: "Email FM to set a shipping preference",
    involvedRoles: [RoleCode.FM],
    receipients: (entity) => Recipients.getByRole(entity, RoleCode.FM),
    content: async (entity: EnrichedReissuance) => {
      // TODO: https://linear.app/centerid/issue/COR-3102
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_SET_SHIPPING_PREFERENCE_SELECTION,
        }),
      );
    },
    type: "email",
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_SET_SHIPPING_PREFERENCE_SELECTION,
          defaultVal: 150,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.NOTEXISTS,
        value: true,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_SET_SHIPPING_PREFERENCE_SELECTION}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1165-70102&node-type=instance&t=rbbuWLVabYoLcOD1-0
    id: R.EMAIL_SET_SHIPPING_PREFERENCE_REMINDER,
    dedupRecipients: true,
    description: "Email FM to remind about shipping preference",
    involvedRoles: [RoleCode.FM],
    type: "email",
    receipients: function getFMs(entity: EnrichedReissuance): IUser[] {
      return Recipients.getByRole(entity, RoleCode.FM);
    },
    content: async (entity: EnrichedReissuance): Promise<ReminderContent> => {
      // TODO: https://linear.app/centerid/issue/COR-3102
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_SET_SHIPPING_PREFERENCE_REMINDER,
        }),
      );
    },
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_SET_SHIPPING_PREFERENCE_REMINDER,
          defaultVal: 135,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.NOTEXISTS,
        value: true,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_SET_SHIPPING_PREFERENCE_REMINDER}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1169-19876&node-type=frame&t=ihmI2OtirHhq1USW-0
    id: R.EMAIL_SHIPPING_CONFIRMATION_CENTRAL,
    description: "Email FM to confirm shipping preference for central shipping",
    dedupRecipients: true,
    involvedRoles: [RoleCode.FM],
    receipients: (entity) => Recipients.getByRole(entity, RoleCode.FM),
    content: async (entity: EnrichedReissuance): Promise<ReminderContent> => {
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_SHIPPING_CONFIRMATION_CENTRAL,
        }),
      );
    },
    type: "email",
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_SHIPPING_CONFIRMATION_CENTRAL,
          defaultVal: 120,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.EQ,
        value: ShippingPreference.central,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_SHIPPING_CONFIRMATION_CENTRAL}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1168-1158&node-type=frame&t=ihmI2OtirHhq1USW-0
    id: R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED,
    dedupRecipients: true,
    description: `Email FM to set a shipping preference ${R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED}`,
    involvedRoles: [RoleCode.FM],
    receipients: (entity) => Recipients.getByRole(entity, RoleCode.FM),
    content: async (entity: EnrichedReissuance): Promise<ReminderContent> => {
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED,
        }),
      );
    },
    type: "email",
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED,
          defaultVal: 120,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.EQ,
        value: ShippingPreference.individual_verified,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    id: R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED,
    dedupRecipients: true,
    description: `Email FM to set a shipping preference ${R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED}`,
    involvedRoles: [RoleCode.FM],
    receipients: (entity) => Recipients.getByRole(entity, RoleCode.FM),
    content: async (entity: EnrichedReissuance): Promise<ReminderContent> => {
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED,
        }),
      );
    },
    type: "email",
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED,
          defaultVal: 120,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.EQ,
        value: ShippingPreference.individual_unverified,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=2273-43313&node-type=instance&t=02gTfvCLKFecfhdM-0
    id: R.PUSH_APPROACHING_NEW_EXPIRATION_SPENDER,
    dedupRecipients: true,
    description: "Push notification to spenders to verify and/or shipping address",
    involvedRoles: [RoleCode.SP],
    type: "pushNotification",
    receipients: (entity) => Recipients.getCardHoldersByCardFormat(entity, "physical"),
    content: async (enrichedEntity) => {
      return Promise.resolve({
        subjectCode: AlertsSubjectCode.PushApproachingNewExpirationSpender,
        meta: ({ entity, user }: NotificationMetaReminderInput) => {
          return {
            userID: user.ID,
            orgID: entity.orgID,
          };
        },
        orgID: enrichedEntity.orgID,
        pushNotificationTitle: "Verify your address",
        pushNotificationBody:
          "Your cards are expiring soon. Verify your address so we can send you a replacement card.",
      });
    },
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.PUSH_APPROACHING_NEW_EXPIRATION_SPENDER,
          defaultVal: 120,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.EQ,
        value: ShippingPreference.individual_verified,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.PUSH_APPROACHING_NEW_EXPIRATION_SPENDER}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1266-77428&node-type=instance&t=1ndvp5H9KF0xhN3b-0
    id: R.PUSH_APPROACHING_NEW_EXPIRATION_SPENDER_REMINDER,
    dedupRecipients: true,
    description: "Push notification to spenders to set shipping preference",
    involvedRoles: [RoleCode.SP],
    type: "pushNotification",
    receipients: (entity) => Recipients.getUsersWithoutVerifiedAddress(entity),
    content: async (enrichedEntity) => {
      return Promise.resolve({
        subjectCode: AlertsSubjectCode.PushApproachingNewExpirationSpender,
        meta: ({ entity, user }: { entity: EnrichedReissuance; user: IUser }) => ({
          userID: user.ID,
          orgID: entity.orgID,
        }),
        orgID: enrichedEntity.orgID,
        pushNotificationBody:
          "Your cards are expiring soon. Verify your address so we can send you a replacement card.",
        pushNotificationTitle: "Verify your address",
      });
    },
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.PUSH_APPROACHING_NEW_EXPIRATION_SPENDER_REMINDER,
          defaultVal: 100,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.EQ,
        value: ShippingPreference.individual_verified,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.PUSH_APPROACHING_NEW_EXPIRATION_SPENDER_REMINDER}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1169-19912&node-type=instance&t=71DPcp0bCfczxQbR-0
    id: R.EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED,
    dedupRecipients: true,
    description: "Email FM to set a shipping preference",
    involvedRoles: [RoleCode.FM],
    receipients: (entity) => Recipients.getByRole(entity, RoleCode.FM),
    content: async (entity: EnrichedReissuance) => {
      // TODO: https://linear.app/centerid/issue/COR-3102
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED,
        }),
      );
    },
    type: "email",
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED,
          defaultVal: 90,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.EQ,
        value: ShippingPreference.individual_verified,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: allowedFields["hasUsersWithUnverifiedAddress"],
        operator: ConditionOperator.EQ,
        value: false,
      },
      {
        property: `remindersSent.${R.EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1922-20148&node-type=frame&t=W8zy4WfgpnLGquCm-0
    id: R.EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED,
    dedupRecipients: true,
    description: "Email FM to inform of users who have not verified address",
    involvedRoles: [RoleCode.FM],
    receipients: (entity) => Recipients.getByRole(entity, RoleCode.FM),
    content: async (entity: EnrichedReissuance) => {
      const data = [["First Name,Last Name,Email,Address1,Address2,City,State,Zip,Country"]];
      const addedLoginIDs = new Set();
      entity.usersWithUnverifiedAddress
        .filter((user) => !addedLoginIDs.has(user?.loginID) && addedLoginIDs.add(user?.loginID))
        .forEach((user) => {
          const { firstName, lastName, loginID, billingAddress, archived } = user || {};
          const { address, address2, city, country, postalCode, state } = billingAddress || {};
          if (!archived) {
            data.push([
              `${firstName},${lastName},${loginID},${address},${
                address2 ?? ""
              },${city},${state},${postalCode},${country}`,
            ]);
          }
        });
      const csv = data.join("\n");
      const buf = Buffer.from(csv);
      const bucketKey = "cid-cs-emails/attachments/";
      const key = `${bucketKey}address-verification_${Utils.newID()}.csv`;
      const params: S3.PutObjectRequest = {
        Bucket: CS_EMAILS_BUCKET,
        Key: key,
        ContentType: "application/csv",
        Body: buf,
        ContentEncoding: "base64",
      };

      const s3 = AWSUtils.createS3();

      await s3.putObject(params).promise();

      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED,
          attachments: [{ filename: key, content: key, contentType: "application/csv" }],
        }),
      );
    },
    type: "email",
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED,
          defaultVal: 90,
        }),
      },
      {
        property: allowedFields["shippingPreference.preference"],
        operator: ConditionOperator.EQ,
        value: ShippingPreference.individual_verified,
      },
      {
        property: allowedFields["hasUsersWithUnverifiedAddress"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1266-77702&node-type=section&m=dev
    id: R.PUSH_CARD_RENEWAL_NOTIFICATION,
    dedupRecipients: false,
    duplicateBy: "virtualCards",
    description: "Push notification to spenders to set shipping preference",
    involvedRoles: [RoleCode.SP],
    type: "pushNotification",
    receipients: (entity) => Recipients.getCardHoldersByCardFormat(entity, "virtual"),
    content: async (enrichedEntity: EnrichedReissuance) => {
      return Promise.resolve({
        subjectCode: AlertsSubjectCode.PushCardRenewalNotification,
        meta: ({
          entity,
          user,
          card,
        }: {
          entity: EnrichedReissuance;
          user: IUser;
          card?: ICard;
        }) => {
          return {
            userID: user?.ID,
            orgID: entity?.orgID,
            cardID: card?.ID,
          };
        },
        orgID: enrichedEntity.orgID,
        pushNotificationBody:
          "Your virtual cards are expiring soon and will auto-renew in 30 days. Tap to learn more",
        pushNotificationTitle: "Virtual card will renew soon",
      });
    },
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.PUSH_CARD_RENEWAL_NOTIFICATION,
          defaultVal: 90,
        }),
      },
      {
        property: allowedFields["hasUsersWithVirtualCards"],
        operator: ConditionOperator.EQ,
        value: ShippingPreference.individual_verified,
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.PUSH_CARD_RENEWAL_NOTIFICATION}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    id: R.PUSH_NEW_EXPIRATION_DETECTED,
    dedupRecipients: false,
    duplicateBy: "virtualCards",
    description: "Push notification to spenders that virtual cards have been renewed",

    involvedRoles: [RoleCode.SP],
    type: "pushNotification",
    receipients: (entity) => Recipients.getCardHoldersByCardFormat(entity, "virtual"),
    content: async (enrichedEntity: EnrichedReissuance) => {
      return Promise.resolve({
        subjectCode: AlertsSubjectCode.PushCardRenewalNotification,
        meta: ({
          entity,
          user,
          card,
        }: {
          entity: EnrichedReissuance;
          user: IUser;
          card?: ICard;
        }) => {
          return {
            userID: user?.ID,
            orgID: entity?.orgID,
            cardID: card?.ID,
          };
        },
        orgID: enrichedEntity.orgID,
        pushNotificationTitle: "Virtual cards have been renewed",
        pushNotificationBody:
          "Please update any subscriptions or accounts with the new CVV and expiry date.",
      });
    },
    conditions: [
      // This will never happen organically; was added for testing purposes
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: -1,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    id: R.EMAIL_NEW_EXPIRATION_DETECTED_SPENDERS,
    dedupRecipients: true,
    description: "Email FM to inform that new expiration detected for VC",
    involvedRoles: [RoleCode.FM],
    type: "email",
    receipients: (entity) => Recipients.getByRole(entity, RoleCode.FM),
    content: async (entity: EnrichedReissuance) => {
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_NEW_EXPIRATION_DETECTED_SPENDERS,
        }),
      );
    },
    conditions: [
      // This will never happen organically; was added for testing purposes
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: -1,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1266-77702&node-type=section&m=dev
    id: R.EMAIL_NEW_EXPIRATION_DETECTED_MANAGERS,
    dedupRecipients: true,
    description:
      "Email FM to inform that new expiration detected for VC, and physical cards have shipped",
    involvedRoles: [RoleCode.FM],
    type: "email",
    receipients: (entity) => Recipients.getByRole(entity, RoleCode.FM),
    content: async (entity: EnrichedReissuance) => {
      // TODO: https://linear.app/centerid/issue/COR-3102
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_NEW_EXPIRATION_DETECTED_MANAGERS,
        }),
      );
    },
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_NEW_EXPIRATION_DETECTED_MANAGERS,
          defaultVal: 50,
        }),
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_NEW_EXPIRATION_DETECTED_MANAGERS}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_NEW_EXPIRATION_DETECTED_SPENDERS}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    //https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1169-40098&t=xDwWohxeMIu4LgsA-0
    id: R.EMAIL_CARDS_RENEWED,
    dedupRecipients: true,
    description: "Email spenders to inform that physical cards have shipped",
    involvedRoles: [RoleCode.SP],
    type: "email",
    receipients: (entity) => Recipients.getCardHoldersByCardFormat(entity, "physical"),
    content: async (entity: EnrichedReissuance) => {
      // TODO: https://linear.app/centerid/issue/COR-3102
      return Promise.resolve(
        emailData({
          fields: entity?.emailFields ?? {},
          template: R.EMAIL_CARDS_RENEWED,
        }),
      );
    },
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.EMAIL_CARDS_RENEWED,
          defaultVal: 50,
        }),
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.EMAIL_CARDS_RENEWED}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
  {
    // https://www.figma.com/design/5bVB7H0wswMP4xak4eTn4H/Card-Re-issuance?node-id=1266-77702&node-type=section&m=dev
    id: R.PUSH_DID_RECEIVE_CARD,
    dedupRecipients: true,
    description: "Push notification to spenders confirm if they've received their reissued cards",
    involvedRoles: [RoleCode.SP],
    type: "pushNotification",
    receipients: (entity) => Recipients.getCardHoldersByCardFormat(entity, "physical"),
    content: async (enrichedEntity: EnrichedReissuance) => {
      return Promise.resolve({
        subjectCode: AlertsSubjectCode.PushDidReceiveCard,
        meta: ({ entity, user }: { entity: EnrichedReissuance; user: IUser }) => {
          return {
            userID: user.ID,
            orgID: entity.orgID,
          };
        },
        orgID: enrichedEntity.orgID,
        pushNotificationTitle: "Did you receive your replacement card?",
        pushNotificationBody: "Let us know if you’ve received your replacement cards.",
      });
    },
    conditions: [
      {
        property: allowedFields.daysBeforeExpiry, // State that is stored in cardProgram
        operator: ConditionOperator.EQ,
        value: getChronoTrigger({
          config,
          reminder: R.PUSH_DID_RECEIVE_CARD,
          defaultVal: 10,
        }),
      },
      {
        property: allowedFields["hasActiveCards"],
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: `remindersSent.${R.PUSH_DID_RECEIVE_CARD}`,
        operator: ConditionOperator.NEQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  },
];
