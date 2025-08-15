import { readFileSync, writeFileSync } from "fs";
import path from "path";
import { getCtxMock } from "@scripts/mock";
import axios from "axios";

import { FlagSourceEnum, type IExpense } from "@core/center-sdk";
import { RoleCode, Time } from "@core/common";

import { getExpenses, getExpensesCount } from "./mongodb";

type TinybirdResponse = {
  quarantined_rows: number;
  successful_rows: number;
};

type SummaryValue = {
  processed: number;
  quarantinedRows: number;
  successfulRows: number;
  error?: unknown;
};

type MigrationParams = {
  env: string;
  sinceDate: string;
  orgIDs: string[];
  tinybirdToken: string;
  tinybirdUrl: string;
};

const summary: Record<string, SummaryValue> = {};

const getCustomFields = (
  { customFields, customFieldsValueIDs }: IExpense,
  split?: IExpense,
): string => {
  const { customFields: splitCustomFields, customFieldsValueIDs: splitCustomFieldsValueIDs } =
    split ?? {};

  const customFieldsUpdated = splitCustomFields ?? customFields;
  const customFieldsValueIDsUpdated = splitCustomFieldsValueIDs ?? customFieldsValueIDs;

  return JSON.stringify(customFieldsValueIDsUpdated ?? customFieldsUpdated);
};

const sleep = (time: number) => {
  return new Promise((res) => {
    setTimeout(() => {
      res(true);
    }, time);
  });
};

const formatExpense = (expense: IExpense, split?: IExpense) => {
  const baseProps = new Set([
    "ID",
    "orgID",
    "amount",
    "approvedDateTime",
    "costCenterID",
    "costCenterName",
    "dateTime",
    "expenseTypeID",
    "expenseTypeName",
    "hasTravelRelatedMerchant",
    "isASplit",
    "isApproved",
    "isMileage",
    "isOOP",
    "isPersonal",
    "isTransactionSettled",
    "lastEventTimeStamp",
    "merchant",
    "merchantData",
    "paymentType",
    "postedDateTime",
    "purpose",
    "rejectedDateTime",
    "status",
    "transactionID",
    "tripID",
    "userFirstName",
    "userFullName",
    "userID",
    "userLastName",
  ]);

  const parentExpenseProps = new Set(["areSplitsInDraft", "hasPersonalSplits", "hasSplits"]);
  const {
    fields,
    flags = [],
    ID,
    merchant: {
      categoryCode: merchantCategoryCode,
      ID: merchantID,
      logoUri: merchantLogo,
      name: merchantName,
    },
  } = expense;

  const hasTravelPolicyFlag = flags?.some((flag) => flag.source === FlagSourceEnum.travelPolicy);

  const newExpense: any = {
    customFields: getCustomFields(expense, split),
    isCompliant: String(!hasTravelPolicyFlag),
    bookingType: fields?.travel?.booking?.type,
    bookingPlatform: fields?.travel?.booking?.platform,
    travelerID: fields?.travel?.travelerID,
    merchantCategoryCode: merchantCategoryCode ?? undefined,
    merchantID,
    merchantLogo,
    merchantName,
  };

  // Ignore not travel related expenses
  if (!newExpense.bookingType || !newExpense.bookingPlatform) return null;

  baseProps.forEach((prop) => {
    const value = split?.[prop] ?? expense[prop];
    if (typeof value === "boolean") {
      newExpense[prop] = String(value);
    } else if (value !== undefined && value !== null) {
      newExpense[prop] = typeof value === "object" ? JSON.stringify(value) : value;
    }
  });

  parentExpenseProps.forEach((prop) => {
    let value = expense[prop];
    if (split) {
      value = "false";
    } else {
      const isValidType = typeof value === "boolean";
      value = isValidType ? String(value) : undefined;
    }
    newExpense[prop] ??= value;
  });

  if (split) {
    newExpense.parentID = ID;
  }

  return newExpense;
};

const prepareExpenses = (expenses: IExpense[]): string => {
  const result = expenses.flatMap((expense) => {
    const formattedExpenses: any[] = [];
    const newExpense = formatExpense(expense);

    if (newExpense) {
      formattedExpenses.push(newExpense);
    }

    if (expense.splits?.length) {
      formattedExpenses.push(
        ...expense.splits.map((split) => formatExpense(expense, split)).filter(Boolean),
      );
    }

    return formattedExpenses;
  });
  return result.map((e) => JSON.stringify(e)).join("\n");
};

const sendToTinybird = async (
  expenses: IExpense[],
  { url, token }: { token: string; url: string },
) => {
  const body = prepareExpenses(expenses);
  const response = await axios.post<TinybirdResponse>(url, body, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return response.data;
};

const main = async () => {
  let migrationParams: MigrationParams;
  try {
    migrationParams = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }
  const { orgIDs, env, sinceDate, tinybirdUrl, tinybirdToken }: MigrationParams = migrationParams;

  process.env.TSID_ENVIRONMENT = env;
  process.env.DB_ENV = env;

  const ctx = getCtxMock(true);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};

  for (const orgID of orgIDs) {
    ctx.user.orgID = orgID;

    let skip = 0;
    const limit = 1000;
    const executionStartDate = Time.now();
    let count = 0;
    let processed = 0;
    let successfulRows = 0;
    let quarantinedRows = 0;
    let err: unknown;

    try {
      const total = await getExpensesCount(ctx, { orgID, executionStartDate, sinceDate });
      console.log(`orgID: ${orgID}.`);
      console.log(`Expenses to process count: ${total}.`);
      do {
        const expenses = await getExpenses(ctx, {
          limit,
          skip,
          orgID,
          executionStartDate,
          sinceDate,
        });
        count = expenses.length;
        if (expenses.length > 0) {
          const tbResponse = await sendToTinybird(expenses, {
            url: tinybirdUrl,
            token: tinybirdToken,
          });
          successfulRows += tbResponse.successful_rows;
          quarantinedRows += tbResponse.quarantined_rows;
        }
        processed += expenses.length;
        console.log(`Processed: ${processed}/${total}.`);
        skip += limit;
        await sleep(500);
      } while (count === limit);
    } catch (error) {
      console.error(error);
      err = error instanceof Error ? error.message : String(error);
    } finally {
      summary[orgID] = {
        processed,
        successfulRows,
        quarantinedRows,
      };
      if (err) {
        summary[orgID]!.error = err;
      }
    }
  }

  writeFileSync("summary.json", JSON.stringify(summary, null, 2));
  // eslint-disable-next-line unicorn/no-process-exit
  process.exit(0);
};

void main();
