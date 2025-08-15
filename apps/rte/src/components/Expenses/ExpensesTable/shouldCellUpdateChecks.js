import { deepEqual } from "fast-equals";

export const shouldTransactionCellUpdate = (
  {
    ID,
    postedDateTime,
    dateTime,
    isMileage,
    customFields,
    hasReceipts,
    receiptAffidavit,
    typesOfReceipts,
    thumbnailURI,
    fields,
    merchant,
  },
  {
    ID: prevID,
    postedDateTime: prevPostedDateTime,
    dateTime: prevDateTime,
    isMileage: prevIsMileage,
    customFields: prevCustomFields,
    hasReceipts: prevHasReceipts,
    receiptAffidavit: prevReceiptAffidavit,
    typesOfReceipts: prevTypesOfReceipts,
    thumbnailURI: prevThumbnailURI,
    fields: prevFields,
    merchant: prevMerchant,
  },
) =>
  !deepEqual(
    {
      ID,
      merchant,
      postedDateTime,
      dateTime,
      isMileage,
      customFields,
      hasReceipts,
      receiptAffidavit,
      typesOfReceipts,
      thumbnailURI,
      fields,
    },
    {
      ID: prevID,
      merchant: prevMerchant,
      postedDateTime: prevPostedDateTime,
      dateTime: prevDateTime,
      isMileage: prevIsMileage,
      customFields: prevCustomFields,
      hasReceipts: prevHasReceipts,
      receiptAffidavit: prevReceiptAffidavit,
      typesOfReceipts: prevTypesOfReceipts,
      thumbnailURI: prevThumbnailURI,
      fields: prevFields,
    },
  );

export const shouldEmployeeCellUpdate = (
  { currentApprover, approvers, approvedBy, rejectedBy, ID, userID, user },
  {
    currentApprover: prevCurrentApprover,
    approvers: prevApprovers,
    approvedBy: prevApprovedBy,
    rejectedBy: prevRejectedBy,
    ID: prevID,
    userID: prevUserID,
    user: prevUser,
  },
) =>
  !deepEqual(
    { currentApprover, approvers, approvedBy, rejectedBy, ID, userID, user },
    {
      currentApprover: prevCurrentApprover,
      approvers: prevApprovers,
      approvedBy: prevApprovedBy,
      rejectedBy: prevRejectedBy,
      ID: prevID,
      userID: prevUserID,
      user: prevUser,
    },
  );

export const shouldFlagsColumnUpdate = (
  { bubbles, hasSplits, splits },
  { bubbles: prevBubbles, hasSplits: prevHasSplits, splits: prevSplits },
) =>
  !deepEqual(
    { bubbles, hasSplits, splits },
    { bubbles: prevBubbles, hasSplits: prevHasSplits, splits: prevSplits },
  );

export const shouldAmountColumnUpdate = (
  {
    currencyCode,
    status: expenseStatus,
    isTransactionSettled,
    approvedDateTime,
    rejectedDateTime,
    isOOP,
    isMileage,
    amount,
  },
  {
    currencyCode: prevCurrencyCode,
    status: prevExpenseStatus,
    isTransactionSettled: prevIsTransactionSettled,
    approvedDateTime: prevApprovedDateTime,
    rejectedDateTime: prevRejectedDateTime,
    isOOP: prevIsOOP,
    isMileage: prevIsMileage,
    amount: prevAmount,
  },
) =>
  !deepEqual(
    {
      amount,
      currencyCode,
      expenseStatus,
      isTransactionSettled,
      approvedDateTime,
      rejectedDateTime,
      isOOP,
      isMileage,
    },
    {
      amount: prevAmount,
      currencyCode: prevCurrencyCode,
      expenseStatus: prevExpenseStatus,
      isTransactionSettled: prevIsTransactionSettled,
      approvedDateTime: prevApprovedDateTime,
      rejectedDateTime: prevRejectedDateTime,
      isOOP: prevIsOOP,
      isMileage: prevIsMileage,
    },
  );
