import axios from "axios";

import Resolvers from "./resolvers";

const { User, Card, Transaction, Statement, Expense, Receipts, Notification, Policy } = Resolvers;

const datadogHeaders = [
  "x-datadog-origin",
  "x-datadog-parent-id",
  "x-datadog-sampling-priority",
  "x-datadog-trace-id",
  "x-datadog-tags",
];

const getBaseApiUrl = (slot) => {
  const envId = process.env.ENV_ID.toLowerCase();
  const env = envId.split("-").pop();
  const slotFormat = /^f[1-9]?$|^f[1][0-9]?$|^f[2][0-4]?$/;
  let prefix;

  if (env === "prod") {
    prefix = slotFormat.test(slot) ? `${slot}-prod-` : "";
  } else {
    prefix = slotFormat.test(slot) ? `${slot}-${env}-` : `${env}2-`;
  }

  return `https://${prefix}api.centercard.com`;
};
export const graphqlHandler = async (event, ctx) => {
  const e = event.length > 0 ? event[0] : event;
  const { field, headers = {} } = e;
  const slot = headers["x-center-cloud-slot"];
  const centerUserAgent = headers["user-agent"];
  const amzUserAgent = headers["x-amz-user-agent"];
  const axiosHeaders = {
    Authorization: headers ? headers.authorization : "",
  };
  if (centerUserAgent) {
    axiosHeaders["x-center-user-agent"] = centerUserAgent;
  }
  if (amzUserAgent) {
    axiosHeaders["x-amz-user-agent"] = amzUserAgent;
  }

  for (const ddHeader of datadogHeaders) {
    if (headers[ddHeader]) {
      axiosHeaders[ddHeader] = headers[ddHeader];
    }
  }

  const baseURL = getBaseApiUrl(slot);
  ctx.axios = axios.create({
    baseURL,
    headers: axiosHeaders,
  });
  switch (field) {
    case "cardActivity-card": {
      return Card.getById(event, ctx);
    }
    case "tx-info": {
      return Transaction.getInfo(event, ctx);
    }
    case "user-cardItems": {
      return User.getCards(event, ctx);
    }
    case "createUser": {
      return User.create(event, ctx);
    }
    case "updateUser": {
      return User.update(event, ctx);
    }
    case "issueCard": {
      return Card.create(event, ctx);
    }
    case "cardApprovalRequest": {
      return Card.createCardApprovalRequest(event, ctx);
    }
    case "updateCardApprovalRequest": {
      return Card.updateCardApprovalRequest(event, ctx);
    }
    case "card-cardInfo": {
      return Card.getCardInfo(event);
    }
    case "updateCardStatus": {
      return Card.updateStatus(event, ctx);
    }
    case "issueReplacementCard": {
      return Card.createReplacement(event, ctx);
    }
    case "statements": {
      return Statement.getAll(event, ctx);
    }
    case "expensesByIDs": {
      return Expense.getExpensesByIDs(event, ctx);
    }
    case "expense-user": {
      return Expense.getUser(event, ctx);
    }
    case "expense-expenseType": {
      return Expense.getExpenseType(event, ctx);
    }
    case "alert-user": {
      return Notification.getUser(event, ctx);
    }
    case "updateExpensesStatus": {
      return Expense.updateExpensesStatus(event, ctx);
    }
    case "updateExpenses": {
      return Expense.updateExpenses(event, ctx);
    }
    case "expenseBulkActionInfo": {
      return Expense.expenseBulkActionInfo(event, ctx);
    }
    case "createExpenseBulkAction": {
      return Expense.createExpenseBulkAction(event, ctx);
    }
    case "cancelExpenseBulkAction": {
      return Expense.cancelExpenseBulkAction(event, ctx);
    }
    case "expense-costCenter": {
      return Expense.getCostCenter(event, ctx);
    }
    case "updateAlertsReadStatus": {
      return Notification.updateAlertsReadStatus(event, ctx);
    }
    case "attachReceiptsToExpense": {
      return Receipts.attachReceiptsToExpense(event, ctx);
    }
    case "detachReceiptsFromExpense": {
      return Receipts.detachReceiptsFromExpense(event, ctx);
    }
    case "updateDefaultApprover": {
      return Policy.updateDefaultApproverBatch(event, ctx);
    }
    case "userForm": {
      return User.getUserForm(event);
    }
    default: {
      throw new Error(`Unknown field, unable to resolve ${field}`);
    }
  }
};
