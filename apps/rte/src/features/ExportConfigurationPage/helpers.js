function getColumnLetters(columnIndexStartFromOne) {
  const ALPHABETS = [
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "G",
    "H",
    "I",
    "J",
    "K",
    "L",
    "M",
    "N",
    "O",
    "P",
    "Q",
    "R",
    "S",
    "T",
    "U",
    "V",
    "W",
    "X",
    "Y",
    "Z",
  ];

  if (columnIndexStartFromOne < 27) {
    return ALPHABETS[columnIndexStartFromOne - 1];
  }
  let res = columnIndexStartFromOne % 26;
  let div = Math.floor(columnIndexStartFromOne / 26);
  if (res === 0) {
    div -= 1;
    res = 26;
  }
  return getColumnLetters(div) + ALPHABETS[res - 1];
}

export const numberToColumnLetters = (num) => {
  const ZZ_COLUMN_NUMBER = 702;
  if (num < 1 || num > ZZ_COLUMN_NUMBER) {
    throw new Error("Invalid column number. We support numbers from 1 to 702");
  }

  return getColumnLetters(num);
};

export const columnLettersToNumber = (letters) =>
  letters?.split("").reduce((r, a) => r * 26 + Number.parseInt(a, 36) - 9, 0);

export const columnLettersRegex = /^[A-Za-z]{1,2}$/;

export const APPROVERS_COLUMN_TYPE = "approvers";

export const ATTENDEES_COLUMN_TYPE = "attendees";

export const CUSTOM_COLUMN_TYPE = "custom-expense-object-field";

export const fieldsWithMultipleColumns = [APPROVERS_COLUMN_TYPE, ATTENDEES_COLUMN_TYPE];

export const APPROVER_CHILD_FIELDS = {
  approvalAction: "approvalAction",
  approvalDate: "approvalDate",
};

export const ATTENDEE_CHILD_FIELDS = {
  businessRelationship: "businessRelationship",
};

export const COLUMN_TYPE_TO_NAME_PROPERTY = {
  [APPROVERS_COLUMN_TYPE]: "userFullName",
  [ATTENDEES_COLUMN_TYPE]: "fullName",
};

export function isMultipleField(name) {
  return fieldsWithMultipleColumns.includes(name);
}

export const parentOnlyTooltipTitle = `For split expenses, if 'parent expenses only' is unchecked then the 
  ID value for each individual split is exported. 
  If checked, then only the ID value of the parent expense is exported.`;

export const parentOnlyTooltipOverlayStyle = {
  minWidth: "23rem",
  maxWidth: "23rem",
  fontSize: "0.75rem",
  overflowWrap: "break-word",
  wordWrap: "break-word",
};
