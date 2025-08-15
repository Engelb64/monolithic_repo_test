import { S3 } from "aws-sdk";

import type { ICard, IComdataCustomerID } from "@core/cards-sdk";
import type { ICostCenter, IExpense, IExpenseType, IOrganization } from "@core/center-sdk";
import type { ICardInfo, ICardTransactionElement, IEventHeader } from "@core/comdata";
import { Utils, type IUser } from "@core/common";
import { fake } from "@core/fake-data";

import { Invoker } from "../utils/Invoker";

const s3 = new S3({ region: "us-west-2" });
const bucket = "test-orgs-bucket";
const env = process.env.TSID_ENVIRONMENT ?? "dev";

export enum TransactionTypes {
  AUTHORIZATION = "AUTHORIZATION",
  POST = "POST",
  CREDIT = "CREDIT",
  REVERSAL = "REVERSAL",
  OOP = "OOP",
}

export type ITransactionData = {
  level2: {
    idMatchNumber: string;
    level2Data: unknown;
    orgID: string;
  }[];
  manual: {
    expenseData: {
      amount: number;
    };
    orgID: string;
    user: {
      ID: string;
      firstName: string;
      lastName: string;
    };
    statusData?: unknown;
    updateData?: unknown;
  }[];
  synthetic: IEventHeader<ICardTransactionElement>[];
};

async function getOrgByID(orgID: string): Promise<IOrganization> {
  const invoker = new Invoker("organizations", "stable", env);
  const request = invoker.send("GET", "/v3.0/{organizationID}/private", {
    path: { organizationID: orgID },
  });
  return Utils.retryWithDelay(async (): Promise<any> => request, true, 3);
}

async function getDataForOrg(
  orgID: string,
  entity: "cards" | "users" | "costcenters",
): Promise<any[]> {
  const invoker = new Invoker(entity, "stable", env);
  const request = invoker.send("GET", "/v3.0/private", { query: { orgid: orgID, limit: -1 } });
  const result: any = await Utils.retryWithDelay(async (): Promise<any> => request, true, 3);

  if (entity === "users" || entity === "costcenters") {
    return result;
  }

  if (entity === "cards") {
    return result.items?.filter((card) => card.statusCode === "Open" && !!card.cardholderID);
  }

  return [];
}

async function getExpenseTypes(orgID: string): Promise<IExpenseType[]> {
  const invoker = new Invoker("expenses", "stable", env);
  const request = invoker.send("GET", "/v3.0/expensetypes", { query: { orgid: orgID, limit: -1 } });
  const result: any = await Utils.retryWithDelay(async (): Promise<any> => request, true, 3);

  return result.filter((et) => !et.isDeleted);
}

function getRandmomNumber(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

function getTransactionTime(params: any): string {
  const { dateFrom, dateTo } = params;
  const timeFrom = Date.parse(dateFrom) ? new Date(dateFrom).getTime() : Date.now();
  const timeTo = Date.parse(dateTo) ? new Date(dateTo).getTime() : timeFrom;
  let resultDate = new Date(timeFrom).toISOString();

  if (timeFrom < timeTo) {
    resultDate = new Date(Math.round(getRandmomNumber(timeFrom, timeTo))).toISOString();
  }

  return resultDate.replace("T", " ").replace("Z", "000");
}

function getAmount(params: any): number {
  const { amount } = params;
  let result = getRandmomNumber(1, 100);
  if (Array.isArray(amount)) {
    const [min, max] = amount;
    result = getRandmomNumber(min || 1, max || 100);
  } else if (typeof amount === "number") {
    result = amount;
  }

  return Number.parseFloat(result.toFixed(2));
}

function getDistance(params: any): number {
  const { distance } = params;
  let result = getRandmomNumber(1000, 10000);
  if (Array.isArray(distance)) {
    const [min, max] = distance;
    result = getRandmomNumber(min || 1000, max || 10000);
  } else if (typeof distance === "number") {
    result = distance;
  }

  return Math.round(result);
}

function newMatchNumber(): string {
  const randomPart = Utils.newID().slice(0, 8).toUpperCase();
  return `SYN${randomPart}`;
}

function getReversalFlag(type: string): string {
  switch (type) {
    case "CREDIT":
      return "C";
    case "REVERSAL":
      return "Y";
    default:
      return "N";
  }
}

function getCard(cards: ICard[], users: IUser[], params): ICardInfo {
  const tokens = params.cardTokens;
  let card, token;

  if (!tokens || tokens.length === 0) {
    const index = Math.round(getRandmomNumber(0, cards.length - 1));
    card = cards[index];
  } else if (tokens && tokens.length === 1) {
    [token] = tokens;
    card = cards.find((c) => c.cardReferenceID === token);
  } else {
    const index = Math.round(getRandmomNumber(0, tokens.length - 1));
    token = tokens[index];
    card = cards.find((c) => c.cardReferenceID === token);
  }

  if (!card) {
    throw new Error(`Cannot find active card with token "${token}"`);
  }

  const cardHolder = users.find((u) => u.ID === card.cardholderID);

  return {
    bin: params.bin || "001122",
    cardHolderFirstName: cardHolder?.firstName || "CARDHOLDER",
    cardHolderLastName: cardHolder?.lastName || "SYNTHETIC",
    cardLastFour: card.last4,
    employeeNumber: card.cardReferenceID,
    misc1: `${env.toUpperCase()}:${card.cardholderID.slice(0, 9).toUpperCase()}`,
    misc2: card.cardholderID.slice(9).toUpperCase(),
    token: card.cardReferenceID,
  };
}

function getRandomRecord(list, selected): any {
  let record, id;

  if (!selected || selected.length === 0) {
    const index = Math.round(getRandmomNumber(0, list.length - 1));
    record = list[index];
  } else if (selected && selected.length === 1) {
    [id] = selected;
    record = list.find((item) => item.ID === id);
  } else {
    const index = Math.round(getRandmomNumber(0, selected.length - 1));
    id = selected[index];
    record = list.find((u) => u.ID === id);
  }

  if (!record) {
    throw new Error(`Cannot find record with ID "${id}"`);
  }

  return record;
}

const createWebhooks = ({
  org,
  users,
  cards,
  comdataID,
  params,
}: {
  cards: ICard[];
  comdataID: IComdataCustomerID;
  org: IOrganization;
  params;
  users: IUser[];
}) => {
  const number = Number.parseInt(params.number) || 1;
  const webhooks: IEventHeader<ICardTransactionElement>[] = [];
  const level2: ITransactionData["level2"] = [];

  for (let i = 0; i < number; i++) {
    const transactionTime = getTransactionTime(params);
    const amount = getAmount(params);
    const idMatchNumber: string = params.transactionID || newMatchNumber();
    const approvalCode: number =
      params.approvalCode ?? fake.number.int({ min: 100000, max: 999990 });
    let postedAmount = amount;

    if (params.type === TransactionTypes.REVERSAL) {
      postedAmount = 0;
    } else if (params.type === TransactionTypes.CREDIT && amount > 0) {
      postedAmount = -amount;
    }

    const card = getCard(cards, users, params);

    const webhook: IEventHeader<ICardTransactionElement> = {
      creationTime: transactionTime,
      event: "card-transaction-events",
      id: Utils.newID(),
      metadata: {
        change: "card-transaction",
        changeTime: transactionTime,
        changeType: "UPDATE",
        isRestored: true,
      },
      customer: {
        accountNumber: comdataID.accountCode,
        id: comdataID.customerID,
      },
      elements: [
        {
          bin: card.bin!,
          card,
          merchant: {
            mcc: params.mcc || "1562",
          },
          pos: {
            acceptLocation: params.acceptLocation || params.merchantName || "SYNTHETIC LOCATION",
            acceptorId: params.acceptorId || "268348010213349",
            entryDescription: params.entryDescription || "SYNTHETIC DESCRIPTION",
            entryType: Number.parseInt(params.entryType) || 10,
          },
          acquirerId: "000000",
          idMatchNumber,
          approvalCode,
          expirationDate: "2024-12-30",
          postControlNumber: fake.number.int({ min: 0, max: 999990 }),
          postedAmount,
          preAuthAmount: amount,
          reversalFlag: getReversalFlag(params.type),
          transactionTime,
          authorizationTime: transactionTime,
          type: params.type,
        },
      ],
    };

    webhooks.push(webhook);

    if (params.type === "POST" && params.level2) {
      let level2Data;

      if (
        typeof params.level2 === "string" &&
        typeof fake.level2data[params.level2] === "function"
      ) {
        level2Data = fake.level2data[params.level2]();
      } else if (typeof params.level2 === "object") {
        level2Data = params.level2;
      }

      level2.push({
        orgID: org.ID,
        idMatchNumber,
        level2Data,
      });
    }
  }

  return { webhooks, level2 };
};

function createExpenses({
  org,
  users,
  costCenters,
  expenseTypes,
  params,
}: {
  costCenters: ICostCenter[];
  expenseTypes: IExpenseType[];
  org: IOrganization;
  params;
  users: IUser[];
}): any {
  const number = Number.parseInt(params.number) || 1;
  const expenses: unknown[] = [];

  for (let i = 0; i < number; i++) {
    const user = getRandomRecord(users, params.users);
    const costCenter = getRandomRecord(costCenters, params.costCenters);
    const expenseType = getRandomRecord(expenseTypes, params.expenseTypes);
    const data: any = {
      orgID: org.ID,
      user: {
        ID: user.ID,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      expenseData: {
        dateTime: getTransactionTime(params),
        isOOP: true,
        isPersonal: !!params.isPersonal,
        isMileage: params.isMileage,
        costCenterID: costCenter.ID,
        expenseTypeID: expenseType.ID,
        merchantCategoryCode: String(params.mcc || 100),
        merchantName: params.merchantName || "Synthetic Merchant",
        purpose: params.purpose || "synthetic",
        fields: {
          forex: null,
        },
      },
    };

    if (params.isMileage) {
      data.updateData = {
        fields: {
          mileage: {
            distanceMode: "Enter manually",
            distanceUnits: "mi",
            isRoundTrip: false,
            route: "[]",
            distance: getDistance(params),
          },
        },
      };
    } else {
      data.expenseData.amount = getAmount(params);
    }

    if (params.status) {
      data.statusData = {
        status: params.status,
      };
    }

    expenses.push(data);
  }

  return expenses;
}

async function publishSyntheticTransactions(data: ITransactionData["synthetic"]): Promise<void> {
  const invoker = new Invoker("transactions", "stable", env);

  while (data.length) {
    const body = data.shift();
    await Utils.retryWithDelay(async () =>
      invoker.send("POST", "/v3.1/card/transaction", { body }),
    );
  }

  return;
}

async function publishManualExpenses(data: ITransactionData["manual"]): Promise<void> {
  const invoker = new Invoker("expenses", "stable", env);

  while (data.length) {
    const record = data.shift()!;
    invoker.setUser({
      ID: record.user.ID,
      orgID: record.orgID,
      roles: ["SP"],
      firstName: record.user.firstName,
      lastName: record.user.lastName,
    });

    const body = {
      ...record.expenseData,
      amount: record.expenseData.amount ? Math.round(record.expenseData.amount * 100) : 0,
    };

    const newExpense = await Utils.retryWithDelay(
      async (): Promise<any> => invoker.send("POST", "/v3.0", { body }),
    );

    if (record.updateData && newExpense?.ID) {
      const params = {
        body: record.updateData,
        path: { expenseID: newExpense.ID },
      };

      await Utils.retryWithDelay(
        async (): Promise<any> => invoker.send("PUT", "/v3.0/{expenseID}", params),
      );
      // we have to update mileage expense twice, because we cannot switch it to manual distance and set distance in single request
      await Utils.retryWithDelay(
        async (): Promise<any> => invoker.send("PUT", "/v3.0/{expenseID}", params),
      );
    }

    if (record.statusData && newExpense?.ID) {
      const params = {
        body: record.statusData,
        path: { expenseID: newExpense.ID },
      };

      await Utils.retryWithDelay(
        async (): Promise<any> => invoker.send("PUT", "/v3.0/{expenseID}/status", params),
      );
    }
  }

  return;
}

async function publishLevel2Data(data: ITransactionData["level2"]): Promise<void> {
  const expensesInvoker = new Invoker("expenses", "stable", env);
  const utilsInvoker = new Invoker("utils", "stable", env);

  while (data.length) {
    const record = data.shift()!;
    const query = { orgid: record.orgID, transactionid: record.idMatchNumber };

    const response: any = await Utils.retryWithDelay(
      async (): Promise<any> => expensesInvoker.send("GET", "/v3.0", { query }),
    );
    const expenses: IExpense[] = response.items ?? null;

    const expense = expenses.find((e) => e.isTransactionSettled);

    if (expense?.isTransactionSettled) {
      const params = {
        path: { expenseID: expense.ID },
        query: { orgid: record.orgID },
        body: record.level2Data,
      };

      await Utils.retryWithDelay(
        async (): Promise<any> =>
          utilsInvoker.send("POST", "/v3.0/synthetic/acxlevel2data/{expenseID}", params),
      );
    } else {
      console.log(
        `Cannot post level2 data for expense ${record.idMatchNumber}, setteled expense not found.`,
      );
    }
  }

  return;
}

export async function generateTransactions(
  orgID: string,
  options: any[],
  caller?: any,
): Promise<ITransactionData> {
  const transactionData: ITransactionData = {
    synthetic: [],
    manual: [],
    level2: [],
  };

  const org = await getOrgByID(orgID);
  const cardProgram = org?.cardPrograms.find((program) => program.active && !!program.comdataID);

  if (!cardProgram) {
    throw new Error(`Cannot get active cardProgram for org ${orgID}`);
  }

  // CR user can run this for any org, FM user can only run this for sandbox org
  if (!org.sandbox && !caller.roles.includes("CR")) {
    throw new Error(`Organization ${org.name} (${orgID}) is not a sandbox.`);
  }

  const users = await getDataForOrg(orgID, "users");
  const cards = await getDataForOrg(orgID, "cards");
  const costCenters = await getDataForOrg(orgID, "costcenters");
  const expenseTypes = await getExpenseTypes(orgID);

  options.forEach((params) => {
    const { type } = params;
    const { webhooks, level2 } = createWebhooks({
      org,
      users,
      cards,
      comdataID: cardProgram.comdataID!,
      params,
    });

    switch (type) {
      case TransactionTypes.AUTHORIZATION:
      case TransactionTypes.POST:
      case TransactionTypes.CREDIT:
      case TransactionTypes.REVERSAL:
        transactionData.synthetic.push(...webhooks);
        if (level2?.length) {
          transactionData.level2.push(...level2);
        }
        break;
      case TransactionTypes.OOP:
        transactionData.manual.push(
          ...createExpenses({ org, users, costCenters, expenseTypes, params }),
        );
        break;
      default:
        break;
    }
  });

  return transactionData;
}

export async function storeTransactions(
  orgID: string,
  transactionData: ITransactionData,
): Promise<string | null> {
  try {
    const key = `orgdata/${orgID}/Expenses-${new Date().toISOString()}.json`;

    const putObject = s3
      .putObject({
        Bucket: bucket,
        Key: key,
        ContentType: "binary",
        Body: Buffer.from(JSON.stringify(transactionData, null, " "), "binary"),
      })
      .promise();

    await Utils.retryWithDelay(async (): Promise<any> => putObject, true, 3);

    return Utils.retryWithDelay(
      async (): Promise<string> =>
        s3.getSignedUrlPromise("getObject", { Bucket: bucket, Key: key, Expires: 600 }),
      true,
      3,
    );
  } catch (err) {
    console.log(err);
    throw err;
  }
}

export async function publishTransactions(transactionData: ITransactionData): Promise<void> {
  if (transactionData.synthetic.length)
    await publishSyntheticTransactions(transactionData.synthetic);
  if (transactionData.manual.length) await publishManualExpenses(transactionData.manual);
  await Utils.wait(5000);
  if (transactionData.level2.length) await publishLevel2Data(transactionData.level2);
}
