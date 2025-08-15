import { CanBeUsedOnType, FormFieldItemType, SectionUIType, Status } from "../Snapshots";
import { SectionName, type ISectionTemplate } from "../Types";

export const forexDetailsSection: Partial<ISectionTemplate> = {
  name: SectionName.TRANSACTION_DETAILS,
  description: "Forex Transaction Details Section",
  isDeleted: false,
  isUserDefined: false,
  isCenterManaged: true,
  lockedFields: [],
  fields: [],
  type: FormFieldItemType.SECTION,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
  uiType: SectionUIType.ForexDetails,
};
