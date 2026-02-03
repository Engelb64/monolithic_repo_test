export enum TravelerGender {
  // V2 genders corresponding to UserPersonalInfo['gender'] and similar fields
  Male = "MALE",
  Female = "FEMALE",
  Unspecified = "UNSPECIFIED",
  Undisclosed = "UNDISCLOSED",
  // Legacy V1 genders corresponding to ComSpotnanaProtoV1CommonUser['gender'] and similar
  // Unknown = 'UNKNOWN',
  // Unrecognized = 'UNRECOGNIZED',
}

export enum TravelerTitle {
  Unknown = "TITLE_UNKNOWN",
  Mr = "MR",
  Ms = "MS",
  Mrs = "MRS",
}

export enum TravelerUserTypes {
  name = "NAME",
  email = "EMAIL",
  emergencyContactInfo = "EMERGENCY_CONTACT_INFO",
  dob = "DOB",
  identityDocs = "IDENTITY_DOCS",
  gender = "GENDER",
  title = "TITLE",
  phoneNumbers = "PHONE_NUMBERS",
  addresses = "POSTAL_ADDRESSES",
}

export const PersonaType = {
  UNKNOWN_PERSONA: "UNKNOWN_PERSONA",
  GUEST: "GUEST",
  EMPLOYEE: "EMPLOYEE",
  PERSONAL: "PERSONAL",
  RELATIVE: "RELATIVE",
  ADHOC: "ADHOC",
} as const;
export type TPersonaType = (typeof PersonaType)[keyof typeof PersonaType];

export enum UserErrorCode {
  /** User id is not valid */
  INVALID_USER_ID = "INVALID_USER_ID",
  /** Spotnana does not recognize email as a valid email (primarily format validation) */
  INVALID_EMAIL = "INVALID_EMAIL",
  /** Email is already registered with a different user */
  EMAIL_ALREADY_REGISTERED = "EMAIL_ALREADY_REGISTERED",
  /** User not found, replaces INVALID_USER_ID in some scenarios post AUG2023 */
  USER_NOT_FOUND = "USER_NOT_FOUND",
}
