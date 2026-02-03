import { notificationRecipientKeys } from "@core/center-sdk";
import { type IUser } from "@core/common";

/** Exclude a couple fields that are not required for input validation */
const requiredNotificationRecipientKeys = notificationRecipientKeys.filter(
  (k) => k !== "loginDecommissioned" && k !== "emailStatus",
);

export const validateUserObject = (user: Partial<IUser>, fields?: string[]): string[] => {
  const requiredFields = fields || requiredNotificationRecipientKeys;
  const failedFields: string[] = [];
  for (const field of requiredFields) {
    if (!user[field] || typeof user[field] !== "string") {
      failedFields.push(field);
    }
  }
  return failedFields;
};

export const getValidEmailFromInvalid = (invalidEmail: string): string => {
  const validMatch = invalidEmail.match(
    /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))/,
  );
  if (!validMatch) {
    return invalidEmail;
  }
  return validMatch[0];
};
