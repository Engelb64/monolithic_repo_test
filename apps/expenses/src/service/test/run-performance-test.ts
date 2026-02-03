import type { IExpense } from "@core/center-sdk";
import { CIDError, ContentType, Env, RoleCode, S3UtilsV2, Services, Utils } from "@core/common";
import { getAuthToken, Mocks, TestCredentials } from "@core/test-utils";
import * as Test from "@core/test-utils";

import OpenAPI from "../swagger.json";

type TResultStats = { all: number[]; avg?: number; max?: number; min?: number };
type TResults = {
  approve: TResultStats;
  firstSplit: TResultStats;
  lastSplit: TResultStats;
  submit: TResultStats;
  update: TResultStats;
  updateFirstSplit: TResultStats;
  updateLastSplit: TResultStats;
};

const environment = Env.stage;
process.env.TSID_ENVIRONMENT = environment;

let orgID: string;
let cardToken: string;
let expenseType: string;
let fmToken: string;
let spToken: string;
const expenses = [];
const firstSplits = [];
const lastSplits = [];
const resultsBucket = "metrics-analytics-bucket";
const resultsPath = "pref-test-results/";

process.env.CID_LOG_LEVEL = "error";

const newApprovalCode = () => {
  // Approval code must be numeric
  return String(Date.now()).slice(0, 8);
};

const sendRequest = async (token, request) => {
  const start = Date.now();
  const response = await Test.callAPI(environment, token, request);

  if (response && response.status > 204) {
    console.log(
      `Request ${request.method} ${request.url} failed with statusCode ${response.status}`,
    );
    throw response.data;
  }

  const time = Date.now() - start;
  return { time, data: response?.data };
};

const saveResults = async ({
  s3,
  bucket,
  path,
  data,
}: {
  bucket: string;
  data: TResults;
  path: string;
  s3: S3UtilsV2;
}): Promise<void> => {
  const getFilename = (format: "json" | "csv") =>
    `${path}${format}/${new Date().toISOString()}.${format}`;

  // Save JSON results
  await s3.writeJSONFile(bucket, getFilename("json"), data);

  // Save CSV results
  const csvHeader = ["name", "min", "max", "avg"];
  let csvBody = "";

  for (const type in data) {
    const stats = data[type]!;
    const row = [type, stats.min, stats.max, stats.avg, ...stats.all];

    while (csvHeader.length - 4 < stats.all.length) {
      csvHeader.push(`call #${csvHeader.length - 3}`);
    }

    csvBody += `${row.join(",")}\n`;
  }

  const csvData = `${csvHeader.join(",")}\n${csvBody}`;

  await s3.writeFile(bucket, getFilename("csv"), csvData, ContentType.csv);
};

class Expenses {
  static async create(ctx, index: number, amount: number): Promise<string> {
    ctx.orgID = orgID;

    const approvalCode = newApprovalCode();
    const postRequest = Utils.getLambdaServiceRequest(
      "utils",
      3,
      0,
      "POST",
      "/v3.0/synthetic/webhook",
      ctx,
    );
    postRequest.body = {
      orgID,
      cardToken,
      merchantName: "expense-perf-test-merchant",
      merchantNameAndLocation: "EXPENSE PERFORMANCE TEST MERCHANT",
      mcc: "1248",
      postedAmount: String(amount / 100), // dollars required
      transactionType: "POST",
      approvalCode,
      idMatchNumberPrefix: `P${index}-`,
    };
    const response = await postRequest.send();
    const { idMatchNumber } = response;

    return idMatchNumber;
  }

  static async update(expenseID) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}`,
      data: {
        purpose: "Updated!",
        expenseTypeID: expenseType,
        receiptAffidavit: {
          receiptAffidavitAvailable: true,
        },
      },
    };

    const result = await sendRequest(spToken, request);
    return result.time;
  }

  static async split(expenseID, trackedResults, amount) {
    const request = {
      method: "POST",
      url: `/expenses/v3.0/${expenseID}/splits`,
      data: {
        amount,
        isPersonal: true,
        expenseTypeID: expenseType,
      },
    };

    const result = await sendRequest(spToken, request);
    trackedResults.push({ expenseID, splitID: result.data.splits[0].ID });
    return result.time;
  }

  static async updateSplit(expenseID, splitID, amount?) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}/splits/${splitID}`,
      data: {
        purpose: "Test",
      },
    };

    if (typeof amount === "number") {
      request.data["amount"] = amount;
    }

    const result = await sendRequest(spToken, request);
    return result.time;
  }

  static async updateStatus(expenseID, status) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}/status`,
      data: {
        status,
      },
    };

    const result = await sendRequest(fmToken, request);
    return result.time;
  }

  static async remove(expenseID, ctx) {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "DELETE",
      "/v3.0/{expenseID}",
      ctx,
    );
    request.pathParams = { expenseID };
    request.queryParams = { orgid: orgID };
    await request.send();
  }
}

const ctx = Mocks.getMockContext({
  service: "expenses-tests",
  useLogger: true,
  params: {
    OpenAPI,
    LambdaServiceRequest: Services.LambdaServiceRequest,
    // Not really an integration test, but this value allows the test to run against stage
    IsIntegrationTest: true,
  },
  overrideEnv: environment,
});
ctx.user.roles = [RoleCode.CR];

const getExpenseByIdMatchNumber = async (idMatchNumber: string): Promise<IExpense> => {
  const getExpense = Utils.getLambdaServiceRequest("expenses", 3, 0, "GET", "/v3.0", ctx);
  getExpense.queryParams = {
    transactionid: idMatchNumber,
    orgid: orgID,
  };
  const foundExpenses = await getExpense.send();
  const [expense] = foundExpenses.items;
  console.log(`found expense ${expense.ID} for ${idMatchNumber}`);
  return expense;
};

const runTest = async () => {
  const results: TResults = {
    approve: { all: [] },
    firstSplit: { all: [] },
    lastSplit: { all: [] },
    submit: { all: [] },
    update: { all: [] },
    updateFirstSplit: { all: [] },
    updateLastSplit: { all: [] },
  };

  console.log("Expense Performance Tests");
  const idMatchNumbers: string[] = [];
  const config = await ctx.queryConfig("test/expense-perf-tests-config");
  ({ orgID, cardToken, expenseType } = config);
  const iterations = config.iterations || 10;
  const numOfSplits = config.numOfSplits || 10;
  let expenseAmount = config.expenseAmount || 10000;

  const perSplitAmount = expenseAmount / numOfSplits;
  // @ ts-expect-error TS2322
  expenseAmount = perSplitAmount * numOfSplits;

  fmToken = await getAuthToken(ctx, TestCredentials.performance.FM);
  spToken = await getAuthToken(ctx, TestCredentials.performance.SP);

  console.log("Creating expenses...");

  while (idMatchNumbers.length < iterations) {
    console.log(`Sending webhook ${idMatchNumbers.length} of ${iterations}`);
    const idMatchNumber = await Expenses.create(ctx, idMatchNumbers.length, expenseAmount);
    idMatchNumbers.push(idMatchNumber);
  }

  // let things stabilize
  console.log("Let expenses stabilize");
  await Utils.wait(5000);

  for (const idMatchNumber of idMatchNumbers) {
    console.log(`Retrieving expense ${idMatchNumber}`);
    let isSettled = false;
    let expense;
    while (!isSettled) {
      try {
        expense = await getExpenseByIdMatchNumber(idMatchNumber);
        isSettled = expense.isTransactionSettled;
      } catch {
        /** ignore 404 */
      }
      if (!isSettled) {
        if (expense)
          console.log(`found expense ${expense.ID} for ${idMatchNumber} that is not settled`);
        await Utils.wait(2000);
      }
    }
    // @ts-expect-error TS2345
    expenses.push(expense.ID);
  }

  console.log(`${expenses.length} expenses created`);
  console.log("Update expense test");

  let index = 0;

  while (iterations > index) {
    const time = await Expenses.update(expenses[index]);
    results.update.all.push(time);
    index++;
  }

  console.log("Update expense test complete.\nResults:", results.update);
  console.log("First split expense test");

  index = 0;

  while (iterations > index) {
    const time = await Expenses.split(expenses[index], firstSplits, perSplitAmount);
    results.firstSplit.all.push(time);
    index++;
  }

  console.log("First split expense test complete.\nResults:", results.firstSplit);
  console.log("Update single split test");

  index = 0;

  while (iterations > index) {
    const split = firstSplits[index];
    // @ts-expect-error TS18048
    const time = await Expenses.updateSplit(split.expenseID, split.splitID);
    results.updateFirstSplit.all.push(time);
    index++;
  }

  console.log("Update single split test complete.\nResults:", results.updateFirstSplit);
  console.log("Creating additional splits...");

  index = 0;
  while (iterations > index) {
    let totalSplits = 2; // counting first + last

    while (numOfSplits > totalSplits) {
      await Expenses.split(expenses[index], [], perSplitAmount);
      totalSplits++;
    }

    index++;
  }

  console.log("Additional splits created.");
  console.log(`${numOfSplits}th split expense test`);

  index = 0;

  while (iterations > index) {
    const time = await Expenses.split(expenses[index], lastSplits, perSplitAmount);
    results.lastSplit.all.push(time);
    index++;
  }

  console.log(`${numOfSplits}th split expense test complete.\nResults:`, results.lastSplit);
  console.log(`Update ${numOfSplits}th split test`);

  index = 0;

  while (iterations > index) {
    const split = lastSplits[index];
    // @ts-expect-error TS18048
    const time = await Expenses.updateSplit(split.expenseID, split.splitID);
    results.updateLastSplit.all.push(time);
    index++;
  }

  console.log(`Update ${numOfSplits}th split test complete.\nResults:`, results.updateLastSplit);
  console.log("Submit expense test");

  index = 0;

  while (iterations > index) {
    const time = await Expenses.updateStatus(expenses[index], "submitted");
    results.submit.all.push(time);
    index++;
  }

  console.log("Submit expense test complete.\nResults:", results.submit);
  console.log("Approve expense test");

  index = 0;

  while (iterations > index) {
    const time = await Expenses.updateStatus(expenses[index], "approved");
    results.approve.all.push(time);
    index++;
  }

  console.log("Approve expense test complete.\nResults:", results.approve);
  console.log("All tests complete.\nResults:");

  for (const type in results) {
    const data = results[type].all;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const avg = Math.round(data.reduce((a, b) => a + b, 0) / data.length);
    results[type].min = min;
    results[type].max = max;
    results[type].avg = avg;
    console.log(`${type}:\n min: ${min}ms, max: ${max}ms, avg: ${avg}ms`);
  }

  const s3 = new S3UtilsV2(ctx);
  const path = `${resultsPath}expenses/`;
  console.log(`Saving results to ${resultsBucket}/${path}`);

  await saveResults({ s3, bucket: resultsBucket, path, data: results });
};

async function main() {
  try {
    await runTest();
  } catch (ex) {
    console.error("encountered error", { error: CIDError.exposeErrorProperties(ex) });
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(-1); // force error in Jenkins
  } finally {
    if (expenses.length) {
      console.log("Cleaning up...");

      while (expenses.length > 0) {
        const expense = expenses.pop();
        await Utils.retry(
          async () => Expenses.remove(expense, ctx),
          () => true,
          3,
        ).catch(() => null);
      }
    }
  }
}

// @ts-expect-error TS1378
await main();
