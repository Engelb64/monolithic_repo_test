export const ISSUE_MODAL_STEPS = {
  CARD_TYPE: "Card type",
  DETAILS: "Details",
  REVIEW: "Review",
};

export const ISSUE_MODAL_BUTTON_NAMES = {
  BACK: "Back",
  ISSUE_CARD: "Issue card",
  NEXT: "Next",
};

export const VALIDATION_ERRORS_VC = {
  BIG_AMOUNT: "Card limit cannot exceed $9,999,999",
  EMPTY_AMOUNT: "Card limit cannot be less than $1",
  INCORRECT_AMOUNT: "Card limit can not have decimal",
  EMPTY_SELECT_CARDHOLDER: "Please enter cardholder name",
  EMPTY_CUSTOM_FIRST_NAME: "Please enter a first name",
  EMPTY_CUSTOM_LAST_NAME: "Please enter a last name",
  INCORRECT_INPUT_FIRST_NAME: "First name can not have numbers or special symbols",
  INCORRECT_INPUT_LAST_NAME: "Last name can not have numbers or special symbols",
  FIRST_NAME_LENGTH_ERROR: "First name cannot be longer than 15 characters.",
  LAST_NAME_LENGTH_ERROR: "Last name cannot be longer than 20 characters.",
  EMPTY_CARD_LIMIT: "Please enter a limit the card.",
  CARD_LIMIT_ERROR: "Card limit cannot exceed $9,999,999, be less than $1, or contain decimals.",
};

export const replaceUrlsWithAnchors = (text: string | null) => {
  if (!text) return "";
  const urlPattern = /https?:\/\/\S+?(?=,|\s|$)/gi;
  return text.replace(urlPattern, (url) => `<a href="${url}" target="_blank">${url}</a>`);
};
