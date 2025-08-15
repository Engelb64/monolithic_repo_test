import { type IUser } from "@core/common";

export const validateUserObject = (user: Partial<IUser>, fields?: string[]): string[] => {
  const requiredFields = fields || ["ID", "loginID", "firstName", "lastName", "emailAddress"];
  const failedFields = [];
  requiredFields.forEach((field) => {
    // @ts-expect-error TS2345
    if (!user[field] || typeof user[field] !== "string") failedFields.push(field);
  });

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
