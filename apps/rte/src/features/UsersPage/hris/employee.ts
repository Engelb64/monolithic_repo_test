import {
  emailOptionsMap,
  firstNameOptionsMap,
  lastNameOptionsMap,
  type Employee,
  type OrgConfig,
} from "../../../services/rest/hris";

const firstNameFromEmployee = (emp: Employee, orgConfig: OrgConfig) => {
  const firstName = emp[firstNameOptionsMap[orgConfig.fieldMappings.firstName]];
  return typeof firstName === "string" ? firstName : undefined;
};

const lastNameFromEmployee = (emp: Employee, orgConfig: OrgConfig) => {
  const lastName = emp[lastNameOptionsMap[orgConfig.fieldMappings.lastName]];
  return typeof lastName === "string" ? lastName : undefined;
};

const emailFromEmployee = (emp: Employee, orgConfig: OrgConfig) => {
  const email = emp[emailOptionsMap[orgConfig.fieldMappings.emailAddress]];
  return typeof email === "string" ? email : undefined;
};

export const hasAllowedFirstName = (emp: Employee, orgConfig: OrgConfig) =>
  new RegExp(/^[a-z' -]{1,15}$/i).test(firstNameFromEmployee(emp, orgConfig) ?? "");

export const hasAllowedLastName = (emp: Employee, orgConfig: OrgConfig) =>
  new RegExp(/^[a-z' -]{1,20}$/i).test(lastNameFromEmployee(emp, orgConfig) ?? "");

export const hasAllowedEmail = (emp: Employee, orgConfig: OrgConfig) =>
  !!emailFromEmployee(emp, orgConfig);

export const canOnboard = (emp: Employee, orgConfig: OrgConfig) => {
  const isFirstNameValid = hasAllowedFirstName(emp, orgConfig);
  const isLastNameValid = hasAllowedLastName(emp, orgConfig);
  const isEmailValid = hasAllowedEmail(emp, orgConfig);
  return isEmailValid && isLastNameValid && isFirstNameValid;
};

export const selectFieldsForEmployee = (emp: Employee, orgConfig: OrgConfig) => {
  const firstName = firstNameFromEmployee(emp, orgConfig);
  const lastName = lastNameFromEmployee(emp, orgConfig);
  const email = emailFromEmployee(emp, orgConfig);
  return { name: `${firstName} ${lastName}`, firstName, lastName, email };
};
