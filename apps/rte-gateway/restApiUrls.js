// User API URLs
const getMe = "/users/v3.0/me";
const getUsers = (queryString = "") => `/users/v3.0${queryString}`;
const getUser = (id, queryString = "") => `/users/v3.0/${id}${queryString}`;
const createUser = () => "/users/v3.0";
const updateUser = (id) => `/users/v3.0/${id}`;

// Card API URLs
const createCard = () => "/cards/v3.0";
const issueCardReplacement = (id) => `/cards/v3.0/${id}/replacement`;
const updateCardStatus = (id) => `/cards/v3.0/${id}/status`;
const updateCardLimit = (id) => `/cards/v3.0/${id}/limit`;
const getCard = (id) => `/cards/v3.0/${id}`;
const getCards = (queryString = "") => `/cards/v3.0${queryString}`;
const getCardsMe = () => "/cards/v3.0/me";
const createCardApprovalRequest = () => "/cards/v3.0/requests";
const updateCardApprovalRequest = (id) => `/cards/v3.0/requests/${id}`;
const searchCardApprovalRequests = () => "/cards/v3.0/requests/search";

// Statement API URLs
const getAll = (year) => `/reports/v3.0/statements/${year}`;

// Expense API URLs
const getExpense = (id, queryString = "") => `/expenses/v3.0/${id}${queryString}`;
const getExpenses = (queryString = "") => `/expenses/v3.0${queryString}`;
const getExpenseType = (id) => `/expenses/v3.0/expensetypes/${id}`;
const getPolicyForm = (queryString = "") => `/expenses/v3.0/policies/forms${queryString}`;
const updateExpense = (id, queryString = "") => `/expenses/v3.0/${id}${queryString}`;
const updateExpenseStatus = (id, queryString = "") => `/expenses/v3.0/${id}/status${queryString}`;

const createExpenseBulkAction = (queryString = "") => `/expenses/v3.0/bulkactions${queryString}`;
const expenseBulkActionInfo = (bulkActionInfoID) =>
  `/expenses/v3.0/bulkactions/${bulkActionInfoID}`;
const cancelExpenseBulkAction = (bulkActionInfoID, bulkActionExecutionID) =>
  `/expenses/v3.0/bulkactions/${bulkActionInfoID}/execution/${bulkActionExecutionID}`;

// Cost Center API URLs
const getCostCenters = (queryString = "") => `/costcenters/v3.0${queryString}`;
const addSpenderToCostCenter = (id) => `/costcenters/v3.0/${id}/spenders`;
const deleteSpenderFromCostCenter = (id, userID) => `/costcenters/v3.0/${id}/spenders/${userID}`;
const updateSpenderCostCenters = (userID) => `/costcenters/v3.0/spenders/${userID}`;

// Notification API URLs
const updateReadStatus = (id) => `/notifications/v3.0/${id}/readstatus`;

// Receipt API restApiUrls
const getReceiptImages = (queryString = "") => `/receipts/v3.0/imageuris${queryString}`;
const getReceiptUploadURI = (queryString = "") => `/receipts/v3.0/uploaduri${queryString}`;
const getReceiptDeletionURI = (queryString = "") => `/receipts/v3.0/deletionuri${queryString}`;
const swapReceiptsURI = (queryString = "") => `/receipts/v3.0/swap${queryString}`;

// Policy API URLs
const rules = () => "/policies/v3.0/rules";
const rulesBulk = () => "/policies/v3.0/rules/bulk";
const updateRule = (id) => `/policies/v3.0/rules/${id}`;

export const UserApiUrls = {
  getMe,
  getUser,
  getUsers,
  createUser,
  updateUser,
};

export const CardApiUrls = {
  createCard,
  issueCardReplacement,
  updateCardStatus,
  updateCardLimit,
  getCard,
  getCards,
  getCardsMe,
  createCardApprovalRequest,
  updateCardApprovalRequest,
  searchCardApprovalRequests,
};

export const StatementApiUrls = {
  getAll,
};

export const ExpenseApiUrls = {
  getExpense,
  getExpenses,
  getExpenseType,
  getPolicyForm,
  updateExpense,
  updateExpenseStatus,
  createExpenseBulkAction,
  expenseBulkActionInfo,
  cancelExpenseBulkAction,
};

export const CostCenterApiUrls = {
  getCostCenters,
  addSpenderToCostCenter,
  deleteSpenderFromCostCenter,
  updateSpenderCostCenters,
};

export const NotificationApiUrls = {
  updateReadStatus,
};

export const ReceiptApiUrls = {
  getReceiptImages,
  getReceiptUploadURI,
  getReceiptDeletionURI,
  swapReceiptsURI,
};

export const PolicyApiUrls = {
  rules,
  rulesBulk,
  updateRule,
};
