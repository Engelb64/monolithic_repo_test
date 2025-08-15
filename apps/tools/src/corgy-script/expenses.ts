import { getCtx, RoleCode, Utils } from "@core/common";
import {
  MongoInstance,
  NullTransformer,
  toDate,
  transformToMongoID,
  type MongoWrapper,
} from "@core/mongo";

import type { IOrgData } from "./types";

const defaultLimit = 1000;
const expenseIdMappings: Record<string, string> = {};

function getOneFM(users: any): any {
  const fms = Object.values(users).filter((user: any) => user.roles.includes(RoleCode.FM));
  const idx = Math.floor(Math.random() * (fms.length - 1));
  return fms[idx];
}

function getOneOf(data: any): any {
  const values = Object.values(data);
  const idx = Math.floor(Math.random() * (values.length - 1));
  return values[idx];
}

async function getExpenses({
  params,
  totalLimit,
  list = [],
  skip = 0,
}: {
  params: IOrgData;
  totalLimit: number;
  list?: any[];
  skip?: number;
}): Promise<any[]> {
  const ctx = getCtx();
  ctx.env = params.env;

  if (params.env !== "prod") {
    MongoInstance.useStandardEndpoint = true;
  }
  const { orgID } = params;
  if (!orgID) throw new Error("orgID is required to get expenses");
  let expenseList = list;
  const instance = new MongoInstance(ctx);
  const transformer = new NullTransformer(ctx);
  const wrapper = (await instance.getWrapper("Expense", transformer)) as MongoWrapper<any>;
  const query = {
    "_id.orgID": transformToMongoID(orgID),
    _deleted: { $exists: false },
  };

  const leftToGet = totalLimit - expenseList.length;
  const limit = leftToGet > defaultLimit ? defaultLimit : leftToGet;
  if (limit < 0) {
    return expenseList;
  }

  const options = {
    limit,
    skip,
  };

  const docs = await wrapper.findArray(query, options);
  if (docs?.length) {
    expenseList = [...expenseList, ...docs];
  }

  if (docs?.length === defaultLimit && expenseList.length < totalLimit) {
    return getExpenses({ params, totalLimit, list: expenseList, skip: skip + defaultLimit });
  }

  return expenseList;
}

function mapExpenseIDs(expense: any): any {
  const oldID = expense._id.ID;
  expenseIdMappings[oldID] = Utils.newID();
}

function remapSplit(split: any, orgID: string, mappers: any): any {
  const { costCenters, expenseTypes, fields } = mappers;

  split.ID = expenseIdMappings[split.ID];

  if (split.costCenter) {
    split.costCenter.ID = {
      ID: costCenters[split.costCenter.ID.ID],
      orgID,
    };
  }

  if (split.expenseType) {
    split.expenseType.ID = {
      ID: expenseTypes[split.expenseType.name],
      orgID,
    };
  }

  if (split.customFields?.length) {
    split.customFields = split.customFields.map((cf) => {
      cf.fieldID = fields[cf.fieldID];
      cf.valueID = null;
      return cf;
    });
  }

  return split;
}

function remapExpense(expense: any, orgID: string, mappers: any): any {
  const { users, costCenters, cards, expenseTypes, flags, fields } = mappers;
  const user = users[expense.user.userID.ID] || getOneOf(users);
  const card = cards[user.ID] || { last4: "0000", token: "[REDACTED]" };
  const expenseID = expenseIdMappings[expense._id.ID];
  expense._id.ID = expenseID;
  expense._id.orgID = orgID;

  const newTransactionID = `CP${expenseID?.slice(0, 8).toUpperCase()}`;

  expense.transactionID = newTransactionID;

  if (expense.relatedTransactions?.length) {
    expense.relatedTransactions = expense.relatedTransactions.map((rt) => {
      const originalIDMN = rt.idMatchNumber;
      rt.idMatchNumber = newTransactionID;
      rt.id = rt.id?.replace(originalIDMN, newTransactionID);
      rt.fingerprint = `synthetic-${expenseID}`;
      return rt;
    });
  }

  if (expense.approvedBy) {
    expense.approvedBy.userID.ID = users[expense.approvedBy.userID.ID]?.ID || "Unknown";
    expense.approvedBy.userID.orgID = orgID;
  }

  if (expense.fields?.travel?.booking) {
    expense.fields.travel.booking.orgID = orgID;
    expense.fields.travel.booking.spenderUserID = user.ID;
    expense.fields.travel.booking.expenseID = expenseID;
    expense.fields.travel.booking.transaction.cardLast4 = card.last4;

    if (expense.fields.travel.booking.airfare) {
      expense.fields.travel.booking.airfare = expense.fields.travel.booking.airfare.map((af) => {
        af.passengerName = "[REDACTED]/[REDACTED]";
        af.ticketNumber = "[REDACTED]";
        return af;
      });
    }

    if (expense.fields.travel.booking.hotel) {
      expense.fields.travel.booking.hotel = expense.fields.travel.booking.hotel.map((h) => {
        h.folioName = "[REDACTED]";
        return h;
      });
    }
  }

  expense.user = {
    userID: {
      ID: user.ID,
      orgID,
    },
    name: `${user.firstName} ${user.lastName}`,
  };

  expense.card = {
    type: "credit",
    last4: card.last4,
    referenceID: card.token,
  };

  expense.costCenterID = costCenters[expense.costCenterID];
  expense.events = [];

  if (expense.expenseTypeName) {
    expense.expenseTypeID = expenseTypes[expense.expenseTypeName] || null;
  }

  if (!expense.expenseTypeID) {
    expense.expenseTypeName = null;
  }

  if (expense.customFields?.length) {
    expense.customFields = expense.customFields.map((cf) => {
      cf.fieldID = fields[cf.fieldID];
      cf.valueID = null;
      return cf;
    });
  }

  if (expense.splits?.length) {
    expense.splits = expense.splits.map((split) => remapSplit(split, orgID, mappers));
  }

  if (expense.approvers) {
    expense.approvers = expense.approvers.map((approver) => {
      const newApprover = users[approver.user.userID.ID] || getOneFM(users);
      approver.user.userID = {
        ID: newApprover.ID,
        orgID,
      };
      approver.user.name = `${newApprover.firstName} ${newApprover.lastName}`;
      return approver;
    });
  }

  if (expense.comments) {
    expense.comments = expense.comments.map((comment) => {
      const newUser = users[comment.user.userID.ID] || getOneFM(users);
      comment.user.userID = {
        ID: newUser.ID,
        orgID,
      };
      comment.user.name = `${newUser.firstName} ${newUser.lastName}`;
      return comment;
    });
  }

  if (expense.flags) {
    expense.flags = expense.flags.map((flag) => {
      flag.ID = flags[flag.ID];
      return flag;
    });
  }

  expense._meta = {
    lastModified: Date.now(),
    skip: true,
  };

  expense._search = {
    ID: expense._id.ID,
  };

  return expense;
}

function transformClonedExpense(doc: any): any {
  const orgID = transformToMongoID(doc._id.orgID);
  doc._id.ID = transformToMongoID(doc._id.ID);
  doc._id.orgID = orgID;
  doc.user.userID.orgID = orgID;
  if (doc.splits) {
    doc.splits = doc.splits.map((split: any) => {
      if (split) {
        split.ID = transformToMongoID(split.ID || Utils.newID());

        if (split.costCenter) {
          split.costCenter.ID = {
            ID: transformToMongoID(split.costCenter.ID?.ID || Utils.newID()),
            orgID,
          };
        }
        if (split.expenseType) {
          split.expenseType.ID.ID = transformToMongoID(split.expenseType.ID?.ID || Utils.newID());
          split.expenseType.ID.orgID = orgID;
        }
        if (split.form?.ID) {
          split.form.ID = transformToMongoID(split.form.ID);
        }
        if (split.form?.version) {
          split.form.version = toDate(split.form.version);
        }
      }
      return split;
    });
  }

  if (doc.approvers) {
    doc.approvers = doc.approvers.map((approver: any) => {
      if (approver?.user) {
        approver.user.userID.orgID = orgID;
      }
      if (approver?.dateTime) {
        approver.dateTime = toDate(approver.dateTime);
      }
      return approver;
    });
  }

  if (doc.comments) {
    doc.comments = doc.comments.map((comment: any) => {
      if (comment?.user) {
        comment.user.userID.orgID = orgID;
      }
      if (comment?.dateTime) {
        comment.dateTime = toDate(comment.dateTime);
      }
      return comment;
    });
  }

  if (doc.relatedTransactions) {
    doc.relatedTransactions = doc.relatedTransactions.map((rt: any) => {
      if (rt?.dateTime) {
        rt.dateTime = toDate(rt.dateTime);
      }
      return rt;
    });
  }

  if (doc.approvedBy) {
    doc.approvedBy.userID.orgID = orgID;
  }

  if (doc.dateTime) {
    doc.dateTime = toDate(doc.dateTime);
  }

  if (doc.lastEventDateTime) {
    doc.lastEventDateTime = toDate(doc.lastEventDateTime);
  }

  if (doc.postedDateTime) {
    doc.postedDateTime = toDate(doc.postedDateTime);
  }

  if (doc.submittedDateTime) {
    doc.submittedDateTime = toDate(doc.submittedDateTime);
  }

  if (doc.approvedDateTime) {
    doc.approvedDateTime = toDate(doc.approvedDateTime);
  }

  if (doc.policyRanDateTime) {
    doc.policyRanDateTime = toDate(doc.policyRanDateTime);
  }

  if (doc.sentBackDateTime) {
    doc.sentBackDateTime = toDate(doc.sentBackDateTime);
  }

  if (doc.exportInfo?.exportDateTime) {
    doc.exportInfo.exportDateTime = toDate(doc.exportInfo.exportDateTime);
  }

  return doc;
}

async function createExpenses(params: IOrgData, expenses: any): Promise<void> {
  const ctx = getCtx();
  ctx.env = params.env;

  if (params.env !== "prod") {
    MongoInstance.useStandardEndpoint = true;
  }

  const instance = new MongoInstance(ctx, undefined, { preferPrimary: true });
  const collection = await instance.getCollection("Expense");

  while (expenses.length) {
    const batch = expenses.splice(0, 500);

    const transformed: any = batch.map((doc: any) => {
      const expenseID = doc?._id?.ID;
      try {
        return transformClonedExpense(doc);
      } catch (e) {
        console.log("transformClonedExpense error", {
          expenseID,
          // @ts-expect-error TS18046
          error: { name: e.name, message: e.message, stack: e.stack || e.stackTrace },
        });
        throw e;
      }
    });

    await collection.insertMany(transformed);
  }

  return;
}

async function setExpenses(params: IOrgData, expenses: any, mappers: any): Promise<void> {
  for (const expense of expenses) {
    mapExpenseIDs(expense);
  }
  const { orgID } = params;
  if (!orgID) throw new Error("orgID is required to set expenses");

  const remappedExpenses = expenses
    .map((expense) => {
      try {
        return remapExpense(expense, orgID, mappers);
      } catch (e) {
        console.log("Cannot remap expense", e);
        return null;
      }
    })
    .filter((expense) => !!expense);

  await createExpenses(params, remappedExpenses);

  return;
}

export async function copyExpenses({
  src,
  dest,
  limit,
  mappers,
}: {
  dest: IOrgData;
  limit: number;
  mappers: any;
  src: IOrgData;
}): Promise<void> {
  console.log("Getting expenses...");
  const expenses = await getExpenses({ params: src, totalLimit: limit });
  await MongoInstance.close();

  console.log(`Copying ${expenses.length} expenses...`);
  await setExpenses(dest, expenses, mappers);
  await MongoInstance.close();

  return;
}
